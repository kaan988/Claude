// Plays the house bots against each other to check the rules (no side should be
// favoured, matches should not all end the same way) and to place the bots on
// the rating scale. Pairings run in parallel, one process each.
// Usage: node scripts/balance.js [matches per pairing]
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createMap, createState } from '../src/engine.js';
import { HOUSE, playOut } from '../src/bots.js';

const PAIRS = [[0, 1], [1, 2], [2, 3], [3, 4], [2, 2], [4, 4]];
const N = Number(process.argv[2] ?? 200);
const job = process.argv[3];

if (job === undefined) {
  PAIRS.forEach((_, i) => fork(fileURLToPath(import.meta.url), [String(N), String(i)]));
} else {
  const [a, b] = PAIRS[job];
  let seed = 1 + job * 100000;
  const t = { a: 0, b: 0, draw: 0, red: 0, black: 0, rounds: 0, reasons: {} };
  const began = Date.now();
  for (let i = 0; i < N; i++) {
    const swap = i % 2 === 1;
    const bots = { red: HOUSE[swap ? b : a].id, black: HOUSE[swap ? a : b].id };
    const map = createMap(seed);
    const { state, rounds } = playOut(map, createState(map), bots, seed++);
    t.rounds += rounds.length / N;
    t.reasons[state.reason] = (t.reasons[state.reason] ?? 0) + 1;
    if (state.winner === 'draw') t.draw++;
    else {
      t[state.winner]++;
      t[(state.winner === 'red') !== swap ? 'a' : 'b']++;
    }
  }
  const p = (t.b + t.draw / 2) / N;
  const gap = p < 1 ? Math.round(400 * Math.log10(p / (1 - p))) : 'over 700';
  console.log(
    `${HOUSE[a].name} vs ${HOUSE[b].name}: ${t.a}-${t.b}, ${t.draw} draws, red ${t.red} black ${t.black},`,
    `${t.rounds.toFixed(1)} rounds, ${JSON.stringify(t.reasons)}${a === b ? '' : `, rating gap ${gap}`}`,
    `(${((Date.now() - began) / N).toFixed(0)} ms per match)`,
  );
}
