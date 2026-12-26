// Krümelkrieg rules. Pure functions, no I/O: the server, the house bots and the
// tests all use exactly this file.

export const SIZE = 7;
export const MAX_ROUNDS = 20;
export const COURSES = [1, 8, 15]; // first round of each course
export const MAX_ORDERS = 6;
export const START_ANTS = 8;
export const NEST_GROWTH = 2;
export const FLANK_BONUS = 2;
export const NESTS = { red: 'B2', black: 'F6' };
export const SIDES = ['red', 'black'];

export const other = (side) => (side === 'red' ? 'black' : 'red');

/** Small seeded generator (mulberry32), so a map can be rebuilt from its seed. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const name = (x, y) => String.fromCharCode(65 + x) + (y + 1);
export const parse = (cell) => {
  const m = /^([A-G])([1-7])$/.exec(String(cell).trim().toUpperCase());
  return m ? [m[1].charCodeAt(0) - 65, Number(m[2]) - 1] : null;
};
/** The same cell seen from the other side of the blanket (180° turn). */
const mirror = (cell) => {
  const [x, y] = parse(cell);
  return name(SIZE - 1 - x, SIZE - 1 - y);
};

export const ALL_CELLS = Array.from({ length: SIZE * SIZE }, (_, i) => name(i % SIZE, Math.floor(i / SIZE)));

const NEIGHBOURS = Object.fromEntries(
  ALL_CELLS.map((cell) => {
    const [x, y] = parse(cell);
    return [
      cell,
      [[0, -1], [1, 0], [0, 1], [-1, 0]]
        .map(([dx, dy]) => [x + dx, y + dy])
        .filter(([a, b]) => a >= 0 && b >= 0 && a < SIZE && b < SIZE)
        .map(([a, b]) => name(a, b)),
    ];
  }),
);
const open = new WeakMap(); // map -> { cell: neighbours without cups }
export function neighbours(map, cell) {
  if (!open.has(map)) {
    open.set(map, Object.fromEntries(ALL_CELLS.map((c) => [c, NEIGHBOURS[c].filter((n) => !map.cups.includes(n))])));
  }
  return open.get(map)[cell];
}

const known = new WeakMap(); // map -> { cell: distances }

/** Steps from `from` to every reachable cell (remembered per map). */
export function distances(map, from) {
  if (!known.has(map)) known.set(map, {});
  const memo = known.get(map);
  if (memo[from]) return memo[from];
  const dist = (memo[from] = { [from]: 0 });
  const queue = [from];
  while (queue.length) {
    const cell = queue.shift();
    for (const next of neighbours(map, cell)) {
      if (dist[next] === undefined) {
        dist[next] = dist[cell] + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

/**
 * A map is point-symmetric, so neither side has an advantage. Three cup pairs
 * stay; the food is served in three courses on different cells, so that nobody
 * can win by sitting on one spot.
 */
export function createMap(seed) {
  const rand = rng(seed);
  const steps = (cell, nest) => {
    const [x, y] = parse(cell);
    const [nx, ny] = parse(nest);
    return Math.abs(x - nx) + Math.abs(y - ny);
  };
  const near = (min, max) => (c) => steps(c, NESTS.red) >= min && steps(c, NESTS.red) <= max;
  // Contested: about as far from one nest as from the other, but not the middle.
  const between = (c) => Math.abs(steps(c, NESTS.red) - steps(c, NESTS.black)) <= 2 && steps(c, 'D4') >= 2;

  for (;;) {
    const taken = new Set(['D4', NESTS.red, NESTS.black]);
    /** Puts something on a free cell that passes `test`, and on its mirror cell. */
    const place = (test, blocked, put) => {
      const free = ALL_CELLS.filter((c) => c !== mirror(c) && !blocked.has(c) && !blocked.has(mirror(c)) && test(c));
      if (!free.length) return false;
      const cell = free[Math.floor(rand() * free.length)];
      for (const c of [cell, mirror(cell)]) {
        blocked.add(c);
        put(c);
      }
      return true;
    };
    const cups = [];
    const offNest = (c) => steps(c, NESTS.red) > 1 && steps(c, NESTS.black) > 1;
    for (let i = 0; i < 3; i++) place(offNest, taken, (c) => cups.push(c));

    const menu = [
      [[3, 'D4'], [2, between], [1, near(1, 2)], [1, near(2, 3)]],
      [[3, between], [1, near(1, 3)], [1, near(3, 4)]],
      [[3, 'D4'], [2, between], [1, near(1, 3)], [1, near(3, 4)]],
    ];
    let ok = true;
    let before = {};
    const courses = menu.map((dishes) => {
      const food = {};
      const blocked = new Set([...taken, ...Object.keys(before)]);
      for (const [value, where] of dishes) {
        if (where === 'D4') food.D4 = value;
        else ok = place(where, blocked, (c) => (food[c] = value)) && ok;
      }
      return (before = food);
    });
    if (!ok) continue;
    const map = { seed, courses, cups: cups.sort(), nests: { ...NESTS } };
    const reach = distances(map, NESTS.red);
    const floor = ALL_CELLS.filter((c) => !cups.includes(c));
    if (floor.every((c) => reach[c] !== undefined) && neighbours(map, 'D4').length >= 3) return map;
  }
}

/** Number of the course (0-2) that is on the blanket in a round. */
export const courseOf = (round) => COURSES.filter((first) => round >= first).length - 1;
/** What lies on the blanket in a round: { cell: value }. */
export const foodAt = (map, round) => map.courses[courseOf(round)];

export function createState(map) {
  return {
    round: 1,
    ants: { [map.nests.red]: { side: 'red', n: START_ANTS }, [map.nests.black]: { side: 'black', n: START_ANTS } },
    crumbs: { red: 0, black: 0 },
    winner: null, // 'red' | 'black' | 'draw'
    reason: null, // 'nest' | 'crumbs' | 'ants' | 'even'
  };
}

export const totalAnts = (state, side) =>
  Object.values(state.ants).reduce((sum, a) => sum + (a.side === side ? a.n : 0), 0);

/**
 * Checks one side's orders against the state. Returns { orders } with merged,
 * normalised orders, or { errors } with one sentence per problem.
 */
export function checkOrders(map, state, side, input) {
  const errors = [];
  const merged = new Map();
  const spent = {};
  const list = Array.isArray(input) ? input : [];
  if (list.length > MAX_ORDERS) errors.push(`At most ${MAX_ORDERS} orders per round, got ${list.length}.`);
  list.forEach((order, i) => {
    const label = `Order ${i + 1}`;
    const from = parse(order?.from);
    const to = parse(order?.to);
    if (!from || !to) return errors.push(`${label}: cells are A1 to G7.`);
    const a = name(...from);
    const b = name(...to);
    const n = order.ants;
    if (!Number.isInteger(n) || n < 1) return errors.push(`${label}: ants must be a whole number of at least 1.`);
    if (map.cups.includes(b)) return errors.push(`${label}: ${b} is a cup, nothing can enter it.`);
    if (!NEIGHBOURS[a].includes(b)) return errors.push(`${label}: ${a} and ${b} do not share an edge.`);
    const here = state.ants[a];
    if (here?.side !== side) return errors.push(`${label}: you have no ants on ${a}.`);
    spent[a] = (spent[a] ?? 0) + n;
    const key = `${a}>${b}`;
    merged.set(key, { from: a, to: b, ants: (merged.get(key)?.ants ?? 0) + n });
  });
  for (const [cell, n] of Object.entries(spent)) {
    if (n > state.ants[cell].n) errors.push(`${cell} holds ${state.ants[cell].n} of your ants, but the orders send ${n}.`);
  }
  return errors.length ? { errors } : { orders: [...merged.values()] };
}

/** Plays one round. Both order lists must have passed checkOrders. */
export function resolve(map, state, orders) {
  const events = [];
  const stay = {};
  for (const [cell, a] of Object.entries(state.ants)) stay[cell] = { ...a };

  // 1. Everyone sets off at the same time.
  const moving = { red: [], black: [] };
  for (const side of SIDES) {
    for (const o of orders[side]) {
      stay[o.from].n -= o.ants;
      moving[side].push({ ...o });
    }
  }

  // 2. Columns that walk into each other on the same edge fight on the way.
  for (const r of moving.red) {
    const b = moving.black.find((m) => m.from === r.to && m.to === r.from);
    if (!b) continue;
    const dead = Math.min(r.ants, b.ants);
    events.push({ type: 'clash', from: r.from, to: r.to, red: r.ants, black: b.ants });
    r.ants -= dead;
    b.ants -= dead;
  }

  // 3. Arrivals join their own ants; if both sides are on a cell, they fight.
  const next = {};
  for (const cell of ALL_CELLS) {
    const force = {};
    for (const side of SIDES) {
      const arrivals = moving[side].filter((m) => m.to === cell && m.ants > 0);
      const home = stay[cell]?.side === side ? stay[cell].n : 0;
      const n = home + arrivals.reduce((sum, m) => sum + m.ants, 0);
      force[side] = { n, bonus: arrivals.length > 1 ? FLANK_BONUS * (arrivals.length - 1) : 0 };
    }
    const { red, black } = force;
    if (red.n && black.n) {
      const gap = red.n + red.bonus - (black.n + black.bonus);
      const side = gap > 0 ? 'red' : gap < 0 ? 'black' : null;
      const left = side ? Math.min(force[side].n, Math.abs(gap)) : 0;
      events.push({
        type: 'battle', cell, red: red.n, black: black.n, redBonus: red.bonus, blackBonus: black.bonus, winner: side, left,
      });
      if (side) next[cell] = { side, n: left };
    } else if (red.n || black.n) {
      next[cell] = red.n ? { side: 'red', n: red.n } : { side: 'black', n: black.n };
    }
  }

  // 4. Enemy ants on a nest end the match.
  const fallen = SIDES.filter((side) => next[map.nests[side]]?.side === other(side));
  for (const side of fallen) events.push({ type: 'nest', cell: map.nests[side], side });

  // 5. Growth: the nest breeds, occupied food feeds.
  const crumbs = { ...state.crumbs };
  const income = { red: 0, black: 0 };
  for (const side of SIDES) {
    const nest = map.nests[side];
    if (fallen.includes(side)) continue;
    next[nest] = { side, n: (next[nest]?.n ?? 0) + NEST_GROWTH };
  }
  for (const [cell, value] of Object.entries(foodAt(map, state.round))) {
    const a = next[cell];
    if (!a) continue;
    a.n += value;
    crumbs[a.side] += value;
    income[a.side] += value;
  }
  if (income.red || income.black) events.push({ type: 'harvest', ...income });

  const after = { round: state.round + 1, ants: next, crumbs, winner: null, reason: null };
  if (fallen.length === 1) {
    after.winner = other(fallen[0]);
    after.reason = 'nest';
  } else if (fallen.length === 2 || state.round >= MAX_ROUNDS) {
    Object.assign(after, count(after));
  }
  if (after.winner) after.round = state.round;
  return { state: after, events };
}

function count(state) {
  const { red, black } = state.crumbs;
  if (red !== black) return { winner: red > black ? 'red' : 'black', reason: 'crumbs' };
  const r = totalAnts(state, 'red');
  const b = totalAnts(state, 'black');
  if (r !== b) return { winner: r > b ? 'red' : 'black', reason: 'ants' };
  return { winner: 'draw', reason: 'even' };
}
