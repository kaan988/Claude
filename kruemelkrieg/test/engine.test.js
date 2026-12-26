import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CELLS, MAX_ROUNDS, NESTS, SIZE, checkOrders, createMap, createState, distances, name, other, parse, resolve, rng, totalAnts,
} from '../src/engine.js';
import { HOUSE, botOrders, playOut } from '../src/bots.js';

const flip = (c) => { const [x, y] = parse(c); return name(SIZE - 1 - x, SIZE - 1 - y); };
const plain = { seed: 0, courses: [{ D4: 3 }, { A7: 3 }, { D4: 3 }], cups: ['G1'], nests: NESTS };
const at = (ants, extra = {}) => ({
  round: 1, crumbs: { red: 0, black: 0 }, winner: null, reason: null, ...extra,
  ants: Object.fromEntries(Object.entries(ants).map(([c, v]) => [c, { side: v > 0 ? 'red' : 'black', n: Math.abs(v) }])),
});
const go = (state, red = [], black = []) => {
  const o = (l) => l.map(([from, to, ants]) => ({ from, to, ants }));
  return resolve(plain, state, { red: o(red), black: o(black) });
};

test('maps are symmetric, connected and reproducible', () => {
  for (let seed = 1; seed <= 500; seed++) {
    const map = createMap(seed);
    assert.deepEqual(map, createMap(seed));
    for (const c of map.cups) assert.ok(map.cups.includes(flip(c)));
    map.courses.forEach((food, i) => {
      for (const [c, v] of Object.entries(food)) {
        assert.equal(food[flip(c)], v);
        assert.ok(!map.cups.includes(c) && !Object.values(NESTS).includes(c));
        assert.equal(map.courses[i + 1]?.[c], undefined, 'every course moves');
      }
    });
    assert.deepEqual(map.courses.map((f) => Object.values(f).reduce((a, b) => a + b)), [11, 10, 11]);
    assert.equal(map.cups.length, 6);
    assert.equal(Object.keys(distances(map, NESTS.red)).length, SIZE * SIZE - 6);
  }
});

test('a mirrored position with mirrored orders gives the mirrored result', () => {
  const turn = (s) => ({
    ...s,
    ants: Object.fromEntries(Object.entries(s.ants).map(([c, a]) => [flip(c), { side: other(a.side), n: a.n }])),
    crumbs: { red: s.crumbs.black, black: s.crumbs.red },
    winner: s.winner === 'red' ? 'black' : s.winner === 'black' ? 'red' : s.winner,
  });
  const turnOrders = (l) => l.map((o) => ({ from: flip(o.from), to: flip(o.to), ants: o.ants }));
  for (let seed = 1; seed <= 200; seed++) {
    const map = createMap(seed);
    let state = createState(map);
    while (!state.winner) {
      const red = botOrders('house-spaeherin', map, state, 'red', seed);
      const black = botOrders('house-arbeiterin', map, state, 'black', seed);
      const a = resolve(map, state, { red, black }).state;
      const b = resolve(map, turn(state), { red: turnOrders(black), black: turnOrders(red) }).state;
      assert.deepEqual(b, turn(a));
      state = a;
    }
  }
});

test('the stronger side keeps the difference, equal strength wipes out both', () => {
  assert.deepEqual(go(at({ C3: 7, C4: -4 }), [['C3', 'C4', 7]]).state.ants.C4, { side: 'red', n: 3 });
  assert.equal(go(at({ C3: 4, C4: -4 }), [['C3', 'C4', 4]]).state.ants.C4, undefined);
});

test('attacking from two directions adds strength but no ants', () => {
  const { state, events } = go(at({ C3: 3, D5: 3, C5: -5 }), [['C3', 'C4', 3], ['D5', 'C5', 3]]);
  assert.equal(events.find((e) => e.type === 'battle').winner, 'black');
  assert.deepEqual(state.ants.C5, { side: 'black', n: 2 });
  const pincer = go(at({ B5: 3, D5: 3, C5: -7 }), [['B5', 'C5', 3], ['D5', 'C5', 3]]);
  assert.deepEqual(pincer.state.ants.C5, { side: 'red', n: 1 }); // 6 + 2 against 7
  const easy = go(at({ B5: 3, D5: 3, C5: -1 }), [['B5', 'C5', 3], ['D5', 'C5', 3]]);
  assert.equal(easy.state.ants.C5.n, 6); // never more than took part
});

test('columns meeting on one edge fight on the way', () => {
  const { state, events } = go(at({ C3: 5, C4: -3 }), [['C3', 'C4', 5]], [['C4', 'C3', 3]]);
  assert.equal(events[0].type, 'clash');
  assert.deepEqual(state.ants.C4, { side: 'red', n: 2 });
  assert.equal(state.ants.C3, undefined);
});

test('food feeds only while occupied, nests breed', () => {
  const { state } = go(at({ D4: 2 }));
  assert.equal(state.ants.D4.n, 5);
  assert.deepEqual(state.crumbs, { red: 3, black: 0 });
  assert.equal(state.ants.B2.n, 2);
  assert.equal(go(at({ D4: 2 }), [['D4', 'D3', 2]]).state.crumbs.red, 0);
});

test('each course is eaten where and when it is served', () => {
  const eat = (cell, round) => go(at({ [cell]: 1 }, { round })).state.crumbs.red;
  assert.deepEqual([7, 8, 14, 15].map((r) => eat('D4', r)), [3, 0, 0, 3]);
  assert.deepEqual([7, 8, 14, 15].map((r) => eat('A7', r)), [0, 3, 3, 0]);
});

test('a nest falls to ants standing on it, not to a lost attack', () => {
  const won = go(at({ E6: 3, F6: -2 }), [['E6', 'F6', 3]]).state;
  assert.deepEqual([won.winner, won.reason], ['red', 'nest']);
  assert.equal(go(at({ E6: 2, F6: -2 }), [['E6', 'F6', 2]]).state.winner, null);
  const both = go(at({ E6: 3, B3: -3 }, { crumbs: { red: 1, black: 2 } }), [['E6', 'F6', 3]], [['B3', 'B2', 3]]).state;
  assert.deepEqual([both.winner, both.reason], ['black', 'crumbs']);
});

test('after the last round crumbs decide, then ants', () => {
  const last = { round: MAX_ROUNDS };
  assert.deepEqual([go(at({ D4: 1 }, last)).state.winner, go(at({ D4: 1 }, last)).state.reason], ['red', 'crumbs']);
  assert.equal(go(at({ A1: 1 }, last)).state.reason, 'ants');
  assert.equal(go(at({}, last)).state.winner, 'draw');
});

test('bad orders are refused with a reason each', () => {
  const s = at({ B2: 5, F6: -5 });
  const bad = (list) => checkOrders(plain, s, 'red', list).errors;
  assert.match(bad([{ from: 'B2', to: 'C3', ants: 1 }])[0], /do not share an edge/);
  assert.match(bad([{ from: 'B2', to: 'B9', ants: 1 }])[0], /A1 to G7/);
  assert.match(bad([{ from: 'F6', to: 'F5', ants: 1 }])[0], /no ants on F6/);
  assert.match(bad([{ from: 'B2', to: 'B3', ants: 3 }, { from: 'B2', to: 'C2', ants: 3 }])[0], /holds 5/);
  for (const ants of [0, -3, 1.5, '4', NaN, undefined]) assert.match(bad([{ from: 'B2', to: 'B3', ants }])[0], /whole number/);
  assert.match(checkOrders(plain, at({ F1: 3 }), 'red', [{ from: 'F1', to: 'G1', ants: 1 }]).errors[0], /cup/);
  assert.match(bad(Array(7).fill({ from: 'B2', to: 'B3', ants: 1 }))[0], /At most 6/);
  assert.deepEqual(checkOrders(plain, s, 'red', [{ from: 'b2', to: 'b3', ants: 1 }, { from: 'B2', to: 'B3', ants: 2 }]).orders,
    [{ from: 'B2', to: 'B3', ants: 3 }]);
});

test('house bots always give valid orders and matches end', () => {
  const rand = rng(5);
  for (const bot of HOUSE) {
    for (let i = 0; i < (bot.id === 'house-koenigin' ? 4 : 25); i++) {
      const seed = Math.floor(rand() * 1e9);
      const map = createMap(seed);
      const foe = HOUSE[i % 4].id;
      let s = createState(map);
      while (!s.winner) {
        for (const side of ['red', 'black']) {
          const raw = HOUSE.find((b) => b.id === (side === 'red' ? bot.id : foe)).play(map, s, side, rand);
          assert.deepEqual(checkOrders(map, s, side, raw).errors, undefined);
        }
        s = resolve(map, s, { red: botOrders(bot.id, map, s, 'red', seed), black: botOrders(foe, map, s, 'black', seed) }).state;
        for (const a of Object.values(s.ants)) assert.ok(Number.isInteger(a.n) && a.n > 0);
        assert.ok(totalAnts(s, 'red') >= 0 && ALL_CELLS.length === 49);
      }
      assert.ok(s.round <= MAX_ROUNDS);
    }
  }
  const map = createMap(3);
  assert.ok(playOut(map, createState(map), { red: 'house-larve', black: 'house-larve' }, 3).rounds.length <= MAX_ROUNDS);
});
