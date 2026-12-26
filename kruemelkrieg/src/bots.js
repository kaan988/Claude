// House bots: always there to play against, and fixed points on the rating
// scale. Their ratings come from scripts/balance.js, not from live matches.
import {
  COURSES, MAX_ORDERS, MAX_ROUNDS, SIDES, checkOrders, courseOf, distances, foodAt, neighbours, other, resolve, rng, totalAnts,
} from './engine.js';

const mine = (state, side) => Object.entries(state.ants).filter(([, a]) => a.side === side);

/** Next cell on a shortest way; `rand` picks among equally short ones. */
function step(map, from, to, rand) {
  const dist = distances(map, to);
  const options = neighbours(map, from).filter((c) => dist[c] === dist[from] - 1);
  return options[Math.floor(rand() * options.length)];
}

function threat(map, state, side, cell) {
  return neighbours(map, cell).reduce((sum, c) => sum + (state.ants[c]?.side === other(side) ? state.ants[c].n : 0), 0);
}

/** Wanders: walks towards random food and never guards anything. */
function wander(map, state, side, rand) {
  const goals = [...Object.keys(foodAt(map, state.round)), map.nests[other(side)]];
  const orders = [];
  for (const [cell, a] of mine(state, side)) {
    if (orders.length >= 3 || a.n < 2 || rand() < 0.35) continue;
    const goal = goals[Math.floor(rand() * goals.length)];
    if (goal === cell) continue;
    orders.push({ from: cell, to: step(map, cell, goal, rand), ants: Math.ceil(a.n * (0.3 + rand() * 0.5)) });
  }
  return orders;
}

/**
 * Greedy with weights: keeps guards on food and nest, sends the rest where the
 * reward per step is best. The queen varies these weights to get candidate plans.
 */
function greedy(map, state, side, rand, w = { food: 1, nest: 0.5, guard: 1, fight: 0.6, noise: 0.15 }) {
  const foe = other(side);
  const free = {};
  for (const [cell, a] of mine(state, side)) {
    const danger = threat(map, state, side, cell);
    let guard = 0;
    if (cell === map.nests[side]) guard = Math.max(0, danger - 1);
    else if (foodAt(map, state.round)[cell]) guard = Math.max(1, Math.min(a.n, Math.round(danger * w.guard)));
    free[cell] = Math.max(0, a.n - guard);
  }
  const next = map.courses[courseOf(state.round) + 1] ?? {};
  const change = COURSES[courseOf(state.round) + 1] ?? Infinity;
  const goals = [
    ...Object.entries(foodAt(map, state.round)).map(([cell, value]) => ({ cell, worth: value * w.food, until: change })),
    ...Object.entries(next).map(([cell, value]) => ({ cell, worth: value * w.food, from: change })),
    { cell: map.nests[foe], worth: 3 * w.nest * (totalAnts(state, side) > totalAnts(state, foe) ? 1.5 : 1) },
    ...mine(state, foe).map(([cell, a]) => ({ cell, worth: w.fight * Math.min(2, a.n / 6) })),
  ];
  if (threat(map, state, side, map.nests[side])) goals.push({ cell: map.nests[side], worth: 4 });
  const planned = {};
  const orders = [];
  const cells = Object.keys(free).sort((a, b) => free[b] - free[a]);
  for (const cell of cells) {
    if (orders.length >= MAX_ORDERS) break;
    if (free[cell] < 1) continue;
    const dist = distances(map, cell);
    let best = null;
    for (const goal of goals) {
      if (goal.cell === cell || !dist[goal.cell]) continue;
      const there = state.ants[goal.cell];
      const need = there?.side === foe ? there.n + 1 : there?.side === side ? 0 : 1;
      if (there?.side === side && !threat(map, state, side, goal.cell)) continue;
      const covered = planned[goal.cell] ?? 0;
      // Food counts only if the walk ends while it is on the blanket.
      const arrival = state.round + dist[goal.cell] - 1;
      if (arrival >= goal.until || arrival < goal.from - 1) continue;
      let score = goal.worth / (dist[goal.cell] + 0.5);
      if (need && covered >= need + 1) score *= 0.35;
      if (need > free[cell] + covered) score *= 0.4;
      score *= 1 + (rand() - 0.5) * 2 * w.noise;
      if (!best || score > best.score) best = { score, goal: goal.cell, need, covered };
    }
    if (!best) continue;
    const to = step(map, cell, best.goal, rand);
    const ahead = state.ants[to]?.side === foe ? state.ants[to].n : 0;
    if (ahead && free[cell] + (planned[to] ?? 0) <= ahead) continue;
    const rich = free[cell] >= 6 && !ahead;
    const ants = rich && best.need <= 2 ? Math.ceil(free[cell] / 2) : free[cell];
    planned[best.goal] = best.covered + ants;
    planned[to] = (planned[to] ?? 0) + ants;
    orders.push({ from: cell, to, ants });
  }
  return orders;
}

const STYLES = [
  { food: 1, nest: 0.5, guard: 1, fight: 0.6, noise: 0.1 },
  { food: 1.4, nest: 0.2, guard: 1, fight: 0.3, noise: 0.3 },
  { food: 0.6, nest: 2, guard: 0.3, fight: 0.6, noise: 0.2 },
  { food: 0.8, nest: 0.4, guard: 0.6, fight: 1.8, noise: 0.3 },
  { food: 1, nest: 0.1, guard: 1.6, fight: 0.4, noise: 0.5 },
];

function value(map, state, side) {
  if (state.winner) return state.winner === side ? 1000 : state.winner === 'draw' ? 0 : -1000;
  const foe = other(side);
  const left = MAX_ROUNDS - state.round + 1;
  const crumbs = state.crumbs[side] - state.crumbs[foe];
  const ants = totalAnts(state, side) - totalAnts(state, foe);
  let income = 0;
  for (const [cell, v] of Object.entries(foodAt(map, state.round))) {
    if (state.ants[cell]?.side === side) income += v;
    else if (state.ants[cell]?.side === foe) income -= v;
  }
  return crumbs + ants * Math.min(1, left / 8) + income * Math.min(4, left);
}

/** Has the worker's instincts, but only follows them in some of the rounds. */
const absent = (focus) => (map, state, side, rand) => (rand() < focus ? greedy : wander)(map, state, side, rand);

/** Looks ahead: plays its own candidate plans against likely replies. */
const lookAhead = (styles, answers, depth) => (map, state, side, rand) => {
  const foe = other(side);
  const own = styles.map((w) => greedy(map, state, side, rand, w));
  own.push([]);
  const replies = answers.map((w) => greedy(map, state, foe, rand, w));
  let best = null;
  for (const plan of own) {
    let sum = 0;
    let worst = Infinity;
    for (const reply of replies) {
      let now = resolve(map, state, { [side]: plan, [foe]: reply }).state;
      for (let d = 0; d < depth && !now.winner; d++) {
        now = resolve(map, now, { red: greedy(map, now, 'red', rand), black: greedy(map, now, 'black', rand) }).state;
      }
      const v = value(map, now, side);
      sum += v;
      worst = Math.min(worst, v);
    }
    const score = 0.6 * (sum / replies.length) + 0.4 * worst;
    if (!best || score > best.score) best = { score, plan };
  }
  return best.plan;
};

export const HOUSE = [
  { id: 'house-larve', name: 'Larve', rating: 230, play: absent(0.25) },
  { id: 'house-spaeherin', name: 'Späherin', rating: 680, play: absent(0.65) },
  { id: 'house-arbeiterin', name: 'Arbeiterin', rating: 1000, play: greedy },
  { id: 'house-soldatin', name: 'Soldatin', rating: 1190, play: lookAhead(STYLES, STYLES.slice(0, 2), 1) },
  { id: 'house-koenigin', name: 'Königin', rating: 1410, play: lookAhead([...STYLES, ...STYLES], STYLES, 3) },
];
export const houseBot = (id) => HOUSE.find((b) => b.id === id);

export function botOrders(id, map, state, side, seed) {
  const rand = rng((seed ^ (state.round * 7919) ^ (side === 'red' ? 17 : 43)) >>> 0);
  const { orders } = checkOrders(map, state, side, houseBot(id).play(map, state, side, rand));
  return orders ?? [];
}

/** Plays a whole match between two bots and returns every round. */
export function playOut(map, start, bots, seed) {
  let state = start;
  const rounds = [];
  while (!state.winner) {
    const orders = Object.fromEntries(SIDES.map((s) => [s, botOrders(bots[s], map, state, s, seed)]));
    const { state: after, events } = resolve(map, state, orders);
    rounds.push({ orders, events, after });
    state = after;
  }
  return { state, rounds };
}
