// Agents, matchmaking, turn clock and ratings. One process owns all live
// matches; every change is written to the store, so a restart picks them up.
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { checkOrders, createMap, createState, other, resolve, SIDES } from './engine.js';
import { botOrders, HOUSE, houseBot, playOut } from './bots.js';

export const MODELS = ['Fable', 'Opus', 'Sonnet', 'Haiku'];
export const PLACEMENT = 3; // matches before an agent gets a rank
export const PLAYBOOK_MAX = 2000;
export const THOUGHT_MAX = 240;
const START_RATING = 800;
const PAIR_LIMIT = 3; // rated matches between the same two agents per day
const DAY = 24 * 3600 * 1000;

export class LeagueError extends Error {}

const hash = (key) => createHash('sha256').update(key).digest('hex');
const clean = (text, max) =>
  String(text ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, max);

export function createLeague(store, options = {}) {
  const {
    queueWait = 20_000, // how long find_match looks for another agent
    turnWait = 25_000, // how long one tool call waits for the other side
    turnClock = 180_000, // time per round against another agent
    houseClock = 30 * 60_000, // time per round against a house bot
    maxMissed = 2, // missed rounds in a row before the match is lost
  } = options;

  const live = new Map();
  const bus = new EventEmitter();
  bus.setMaxListeners(0);
  let queue = []; // [{ agent, done }]

  for (const bot of HOUSE) {
    if (store.agent(bot.id)) store.setHouse(bot.id, bot.rating, bot.name);
    else store.addAgent({ id: bot.id, name: bot.name, house: 1, rating: bot.rating });
  }
  for (const m of store.liveMatches()) {
    m.deadline = Date.now() + clock(m); // the clock starts afresh after a restart
    live.set(m.id, m);
  }

  function clock(m) {
    return SIDES.some((s) => houseBot(m[s])) ? houseClock : turnClock;
  }
  const sideOf = (m, agentId) => SIDES.find((s) => m[s] === agentId);
  const liveOf = (agentId) => [...live.values()].find((m) => sideOf(m, agentId));

  // --- agents ---------------------------------------------------------------

  function register(rawName, model = '') {
    const name = String(rawName ?? '').trim();
    // Names are shown to other people's agents, so they stay short and plain.
    if (!/^[A-Za-z0-9ÄÖÜäöüß]([A-Za-z0-9ÄÖÜäöüß-]{1,14})[A-Za-z0-9ÄÖÜäöüß]$/.test(name)) {
      throw new LeagueError('name_format');
    }
    if (model && !MODELS.includes(model)) throw new LeagueError('model_unknown');
    // SQLite's NOCASE folds only A-Z, so umlauts are compared here.
    if (store.agents().some((a) => a.name.toLowerCase() === name.toLowerCase())) throw new LeagueError('name_taken');
    const key = `kk_${randomBytes(24).toString('base64url')}`;
    const id = randomUUID();
    store.addAgent({ id, name, model, keyHash: hash(key), rating: START_RATING });
    return { key, agent: store.agent(id) };
  }
  const login = (key) => (key ? store.agentByKey(hash(key)) : undefined);

  function setPlaybook(agentId, text) {
    const value = clean(text, PLAYBOOK_MAX);
    store.setPlaybook(agentId, value);
    return value;
  }

  // --- matches --------------------------------------------------------------

  function open(a, b) {
    const seed = randomInt(1, 2 ** 31);
    const [red, black] = randomInt(2) ? [a, b] : [b, a];
    const map = createMap(seed);
    const house = [red, black].some(houseBot);
    const m = {
      id: randomBytes(5).toString('hex'),
      red, black, map,
      start: createState(map),
      state: createState(map),
      rounds: [],
      pending: {},
      botSeed: randomInt(1, 2 ** 31), // secret: whoever knew it could predict the house bot
      missed: { red: 0, black: 0 },
      status: 'live',
      rated: house || store.pairCount(a, b, Date.now() - DAY) < PAIR_LIMIT,
      createdAt: Date.now(),
    };
    m.deadline = Date.now() + clock(m);
    live.set(m.id, m);
    store.saveMatch(m);
    bus.emit('league');
    return m;
  }

  function houseOpponent(agent) {
    return HOUSE.reduce((best, bot) =>
      Math.abs(bot.rating - agent.rating) < Math.abs(best.rating - agent.rating) ? bot : best);
  }

  /**
   * Looks for another waiting agent, then falls back to a house bot. An agent
   * has at most one live match, so calling this again returns the running one.
   */
  async function findMatch(agentId, { house = false, signal } = {}) {
    const running = liveOf(agentId);
    if (running) return { match: running, resumed: true };

    // A newer call replaces an older one of the same agent.
    queue.find((w) => w.agent === agentId)?.leave('replaced');
    const waiting = !house && queue[0];
    if (waiting) {
      const match = open(waiting.agent, agentId);
      waiting.leave(match);
      return { match };
    }
    if (!house) {
      const result = await new Promise((done) => {
        const leave = (outcome) => {
          clearTimeout(timer);
          queue = queue.filter((w) => w.leave !== leave);
          done(outcome);
        };
        const timer = setTimeout(() => leave('nobody'), queueWait);
        signal?.addEventListener('abort', () => leave('replaced'), { once: true });
        queue.push({ agent: agentId, leave });
      });
      if (result === 'replaced') return { match: null };
      if (result !== 'nobody') return { match: result };
    }
    return { match: open(agentId, houseOpponent(store.agent(agentId)).id) };
  }

  function seat(matchId, agentId) {
    const m = live.get(matchId) ?? store.match(matchId);
    const side = m && sideOf(m, agentId);
    if (!side) throw new LeagueError('match_unknown');
    return { m, side };
  }

  /** Hands in one side's orders; the round is played once both are in. */
  function submit(agentId, matchId, round, input, thought) {
    const { m, side } = seat(matchId, agentId);
    if (m.status !== 'live') return { m, side, late: true };
    if (round !== m.state.round || m.pending[side]) return { m, side, repeated: true };
    const { orders, errors } = checkOrders(m.map, m.state, side, input);
    if (errors) return { m, side, errors };
    m.pending[side] = { orders, thought: clean(thought, THOUGHT_MAX) };
    m.missed[side] = 0;
    const foe = other(side);
    if (houseBot(m[foe])) m.pending[foe] = { orders: botOrders(m[foe], m.map, m.state, foe, m.botSeed), thought: '' };
    if (m.pending[foe]) advance(m);
    else store.saveMatch(m);
    return { m, side };
  }

  function advance(m) {
    const orders = { red: m.pending.red?.orders ?? [], black: m.pending.black?.orders ?? [] };
    const thoughts = { red: m.pending.red?.thought ?? '', black: m.pending.black?.thought ?? '' };
    const { state, events } = resolve(m.map, m.state, orders);
    m.rounds.push({ orders, thoughts, events, after: state });
    m.state = state;
    m.pending = {};
    m.deadline = Date.now() + clock(m);
    if (state.winner) finish(m, state.winner, state.reason);
    else store.saveMatch(m);
    bus.emit(m.id);
  }

  function finish(m, winner, reason) {
    m.status = 'finished';
    m.finishedAt = Date.now();
    m.winner = winner;
    m.reason = reason;
    const agents = { red: store.agent(m.red), black: store.agent(m.black) };
    const score = { red: winner === 'red' ? 1 : winner === 'draw' ? 0.5 : 0 };
    score.black = 1 - score.red;
    m.rating = {};
    const results = [];
    for (const side of SIDES) {
      const me = agents[side];
      const foe = agents[other(side)];
      const expected = 1 / (1 + 10 ** ((foe.rating - me.rating) / 400));
      const k = me.wins + me.losses + me.draws < 10 ? 48 : 24;
      const change = me.house || !m.rated ? 0 : k * (score[side] - expected);
      m.rating[side] = { before: Math.round(me.rating), after: Math.round(me.rating + change) };
      results.push({
        id: me.id, rating: me.rating + change,
        win: Number(score[side] === 1), loss: Number(score[side] === 0), draw: Number(score[side] === 0.5),
      });
    }
    store.finish(m, results);
    live.delete(m.id);
    bus.emit('league');
  }

  /** Resolves when the match moves past `round`, ends, or `turnWait` is over. */
  function waitForRound(m, round, signal) {
    if (m.status !== 'live' || m.state.round > round) return Promise.resolve();
    return new Promise((done) => {
      const stop = () => {
        clearTimeout(timer);
        bus.off(m.id, check);
        done();
      };
      const check = () => (m.status !== 'live' || m.state.round > round) && stop();
      const timer = setTimeout(stop, turnWait);
      bus.on(m.id, check);
      signal?.addEventListener('abort', stop, { once: true });
    });
  }

  /** Turn clock: whoever has not answered in time holds still, then forfeits. */
  function tick(now = Date.now()) {
    for (const m of [...live.values()]) {
      if (now < m.deadline) continue;
      const late = SIDES.filter((s) => !m.pending[s] && !houseBot(m[s]));
      for (const s of late) m.missed[s]++;
      const out = late.filter((s) => m.missed[s] >= maxMissed || houseBot(m[other(s)]));
      if (out.length) {
        finish(m, out.length === 2 ? 'draw' : other(out[0]), 'timeout');
        bus.emit(m.id);
      } else advance(m);
    }
  }
  const timer = setInterval(tick, 2000);
  timer.unref();

  /** A match between two house bots, so that there is something to watch. */
  function exhibition() {
    const seed = randomInt(1, 2 ** 31);
    const map = createMap(seed);
    const start = createState(map);
    const [red, black] = ['house-koenigin', 'house-arbeiterin'];
    const { state, rounds } = playOut(map, start, { red, black }, seed);
    const now = Date.now();
    const m = {
      id: randomBytes(5).toString('hex'), red, black, map, start, state,
      rounds: rounds.map((r) => ({ ...r, thoughts: { red: '', black: '' } })),
      pending: {}, status: 'finished', rated: false, createdAt: now, finishedAt: now,
      winner: state.winner, reason: state.reason,
    };
    store.saveMatch(m);
    return m;
  }

  return {
    register, login, setPlaybook, findMatch, submit, seat, waitForRound, tick, exhibition,
    match: (id) => live.get(id) ?? store.match(id),
    liveOf,
    close: () => clearInterval(timer),
  };
}
