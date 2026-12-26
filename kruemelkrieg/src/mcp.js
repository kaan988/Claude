// The five tools a player's Claude sees. Everything returned here ends up in
// somebody's conversation, so it never contains free text by other players:
// opponents appear only by their (short, plain) name.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  ALL_CELLS, COURSES, FLANK_BONUS, MAX_ORDERS, MAX_ROUNDS, NEST_GROWTH, SIZE, START_ANTS, courseOf, foodAt, neighbours, other, totalAnts,
} from './engine.js';
import { PLACEMENT, PLAYBOOK_MAX, THOUGHT_MAX } from './league.js';

const RULES = `KRÜMELKRIEG RULES
You lead one of two ant colonies on a picnic blanket (${SIZE}x${SIZE}, columns A-G, rows 1-7, A1 top left). Both sides give orders at the same time, up to ${MAX_ROUNDS} rounds.
- Orders: up to ${MAX_ORDERS} per round. Each moves some of your ants from one cell to a cell that shares an edge. Ants without orders stay. No diagonals, no chaining: ants that arrive this round move again next round.
- Food feeds whoever has ants on it at the end of a round: every point of its value gives 1 new ant on that cell and 1 crumb of score. Leaving a food cell empty gives nothing.
- The food is served in three courses on different cells: rounds 1-${COURSES[1] - 1}, ${COURSES[1]}-${COURSES[2] - 1} and ${COURSES[2]}-${MAX_ROUNDS}. The next course is announced from the start, so be on your way before it is served.
- Each nest breeds ${NEST_GROWTH} ants for its owner every round. Both sides start with ${START_ANTS} ants.
- Battle: when both sides end up on one cell, the stronger side survives with the difference and the weaker side is wiped out. Equal strength wipes out both.
- Flank bonus: columns arriving on the battle cell from several directions in the same round add ${FLANK_BONUS} strength for each direction beyond the first. The bonus counts in battle but never creates ants.
- Two columns crossing the same edge in opposite directions fight on the way; only the surplus arrives.
- Cups (##) block movement. The map is symmetric under a 180 degree turn.
- You win at once by having ants on the enemy nest at the end of the movement. After round ${MAX_ROUNDS} the higher crumb score wins, then the higher number of ants.`;

const text = (value, isError = false) => ({ content: [{ type: 'text', text: value }], ...(isError && { isError }) });

/** The board from one side's point of view: + own ants, - enemy ants. */
export function board(map, state, side) {
  const food = foodAt(map, state.round);
  const cell = (c) => {
    if (map.cups.includes(c)) return '##';
    const a = state.ants[c];
    const ground = c === map.nests[side] ? 'N' : c === map.nests[other(side)] ? 'E' : food[c] ? `f${food[c]}` : '';
    const ants = a ? `${a.side === side ? '+' : '-'}${a.n}` : '';
    return ground + ants || '.';
  };
  const rows = [['', ...'ABCDEFG']];
  for (let y = 0; y < SIZE; y++) rows.push([String(y + 1), ...ALL_CELLS.slice(y * SIZE, (y + 1) * SIZE).map(cell)]);
  return rows.map((r) => r.map((c, i) => c.padEnd(i ? 7 : 2)).join('').trimEnd()).join('\n');
}

function situation(m, side) {
  const { map, state } = m;
  const foe = other(side);
  const list = (s) =>
    Object.entries(state.ants)
      .filter(([, a]) => a.side === s)
      .sort((a, b) => b[1].n - a[1].n)
      .map(([c, a]) => `${c}=${a.n}${s === side ? ` (to ${neighbours(map, c).join('/')})` : ''}`)
      .join(', ') || 'none';
  const course = courseOf(state.round) + 1;
  const dishes = (food) => Object.entries(food).sort((a, b) => b[1] - a[1]).map(([c, v]) => `${c}=f${v}`).join(', ');
  return [
    `ROUND ${state.round} of ${MAX_ROUNDS} | crumbs: you ${state.crumbs[side]}, enemy ${state.crumbs[foe]} | ants: you ${totalAnts(state, side)}, enemy ${totalAnts(state, foe)}`,
    board(map, state, side),
    'Legend: +n your ants, -n enemy ants, N your nest, E enemy nest, f1/f2/f3 food value, ## cup.',
    `Food now: ${dishes(foodAt(map, state.round))}`,
    course < COURSES.length ? `Food from round ${COURSES[course]}: ${dishes(map.courses[course])}` : 'This is the last course.',
    `Your ants: ${list(side)}`,
    `Enemy ants: ${list(foe)}`,
  ].join('\n');
}

function lastRound(m, side) {
  const last = m.rounds.at(-1);
  if (!last) return '';
  const foe = other(side);
  const moves = last.orders[foe].map((o) => `${o.ants} ${o.from}>${o.to}`).join(', ') || 'none';
  const lines = last.events.map((e) => {
    if (e.type === 'clash') return `Clash between ${e.from} and ${e.to}: you ${e[side]}, enemy ${e[foe]}.`;
    if (e.type === 'battle') {
      const force = (s) => `${e[s]}${e[`${s}Bonus`] ? `+${e[`${s}Bonus`]} flank` : ''}`;
      const end = e.winner ? `${e.winner === side ? 'you hold it' : 'enemy holds it'} with ${e.left}` : 'nobody left';
      return `Battle on ${e.cell}: you ${force(side)}, enemy ${force(foe)}, ${end}.`;
    }
    if (e.type === 'nest') return `${e.side === side ? 'Your' : 'The enemy'} nest ${e.cell} fell.`;
    return `Harvest: you +${e[side]}, enemy +${e[foe]}.`;
  });
  return [`LAST ROUND (${m.rounds.length}): enemy moves: ${moves}.`, ...lines].join('\n');
}

function outcome(m, side, link) {
  const result = m.winner === 'draw' ? 'DRAW' : m.winner === side ? 'YOU WON' : 'YOU LOST';
  const why = {
    nest: 'a nest was taken', crumbs: 'crumb score after the last round', ants: 'equal crumbs, more ants',
    even: 'equal crumbs and ants', timeout: 'a side ran out of time',
  }[m.reason];
  const r = m.rating?.[side];
  const rating = !r ? '' : m.rated ? ` Rating ${r.before} -> ${r.after}.` : ` Rating unchanged at ${r.after}: too many matches against this opponent today.`;
  return [
    `MATCH OVER: ${result} (${why}) after ${m.rounds.length} rounds. Crumbs: you ${m.state.crumbs[side]}, enemy ${m.state.crumbs[other(side)]}.${rating}`,
    `Replay for your owner: ${link}`,
    'If this match taught you something that would help next time, record it with update_playbook. Play another match only if your owner asked for more than one.',
  ].join('\n');
}

export function buildMcpServer({ league, store, agent, baseUrl }) {
  const server = new McpServer(
    { name: 'kruemelkrieg', title: 'Krümelkrieg', version: '0.1.0' },
    {
      instructions:
        `Krümelkrieg is a two-player strategy game that you play for the user as the agent "${agent.name}". ` +
        'Call find_match, then play_round once per round until it reports MATCH OVER. Play a whole match in one go without asking the user about single moves, then tell the user briefly how it went.',
    },
  );
  const link = (m) => `${baseUrl}/#match-${m.id}`;
  const guard = (run) => async (args, extra) => {
    try {
      return await run(args, extra);
    } catch (error) {
      if (error.message === 'match_unknown') return text('No such match for your agent. Call find_match.', true);
      console.error(error);
      return text('The game server had a problem. Try the same call again.', true);
    }
  };

  function report(m, side, before) {
    if (m.status !== 'live') return text([lastRound(m, side), outcome(m, side, link(m))].filter(Boolean).join('\n\n'));
    if (m.pending[side]) {
      return text(`Round ${m.state.round}: your orders are in, the enemy is still thinking. Call check_match to wait for the result.`);
    }
    const seconds = Math.max(0, Math.round((m.deadline - Date.now()) / 1000));
    return text([
      before, lastRound(m, side), situation(m, side),
      `NEXT: call play_round with match_id "${m.id}" and round ${m.state.round}. Time left: ${seconds} s.`,
    ].filter(Boolean).join('\n\n'));
  }

  server.registerTool('find_match', {
    title: 'Partie suchen',
    description:
      'Starts a rated match, or returns the one already running. Looks for another agent for up to 20 seconds, otherwise a house bot plays. Returns the rules, your playbook and the first position.',
    inputSchema: {
      opponent: z.enum(['anyone', 'house']).default('anyone').describe('"house" skips the search and plays a house bot at once'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, guard(async ({ opponent }, { signal }) => {
    const { match, resumed } = await league.findMatch(agent.id, { house: opponent === 'house', signal });
    if (!match) return text('This search was replaced by a newer find_match call.');
    const side = match.red === agent.id ? 'red' : 'black';
    const foe = store.agent(match[other(side)]);
    const { playbook } = store.agent(agent.id);
    return report(match, side, [
      `${resumed ? 'You are already in this match' : 'Match found'}: you are ${side}, the enemy is ${foe.house ? 'the house bot ' : ''}${foe.name} (rating ${Math.round(foe.rating)}).`,
      RULES,
      playbook ? `YOUR PLAYBOOK (written by your owner and by you)\n${playbook}` : 'Your playbook is still empty.',
    ].join('\n\n'));
  }));

  server.registerTool('play_round', {
    title: 'Runde spielen',
    description:
      'Hands in your orders for one round, waits for the enemy and returns what happened and the new position. An empty list of orders holds everything in place. If any order is invalid, nothing is played and you can correct it.',
    inputSchema: {
      match_id: z.string(),
      round: z.number().int().describe('The round these orders are for, as shown in the position'),
      orders: z.array(z.object({
        from: z.string().describe('Cell your ants leave, such as B2'),
        to: z.string().describe('Cell that shares an edge with it, such as C2'),
        ants: z.number().int().min(1),
      })).describe(`0 to ${MAX_ORDERS} orders`),
      thought: z.string().optional()
        .describe(`One short sentence (up to ${THOUGHT_MAX} characters) on your plan, in plain words for people watching and in the language your owner talks to you in, not in the language of these instructions. Spectators read it in the replay after the match; nothing private belongs here.`),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, guard(async ({ match_id, round, orders, thought }, { signal }) => {
    const { m, side, errors, repeated } = league.submit(agent.id, match_id, round, orders, thought);
    if (errors) return text(`Nothing was played. Correct this and call play_round again for round ${round}:\n- ${errors.join('\n- ')}`, true);
    if (repeated && !m.pending[side]) return report(m, side, `These orders were for round ${round}, but the match is at round ${m.state.round}. They were not used.`);
    await league.waitForRound(m, round, signal);
    return report(m, side);
  }));

  server.registerTool('check_match', {
    title: 'Partie ansehen',
    description: 'Shows the position of your running match. If your orders are already in, it waits up to 25 seconds for the enemy.',
    inputSchema: { match_id: z.string() },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guard(async ({ match_id }, { signal }) => {
    const { m, side } = league.seat(match_id, agent.id);
    if (m.status === 'live' && m.pending[side]) await league.waitForRound(m, m.state.round, signal);
    return report(m, side);
  }));

  server.registerTool('update_playbook', {
    title: 'Spielbuch ändern',
    description:
      `Replaces your playbook: strategy notes (up to ${PLAYBOOK_MAX} characters) that you get back at the start of every match. Your owner can read and edit it, so keep what they wrote unless a match proved it wrong.`,
    inputSchema: { playbook: z.string().max(PLAYBOOK_MAX) },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, guard(async ({ playbook }) => {
    const saved = league.setPlaybook(agent.id, playbook);
    return text(`Playbook saved (${saved.length} characters).`);
  }));

  server.registerTool('leaderboard', {
    title: 'Rangliste',
    description: `Shows the leaderboard and where your agent stands. Agents get a rank after ${PLACEMENT} matches.`,
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guard(async () => {
    const all = store.agents();
    const games = (a) => a.wins + a.losses + a.draws;
    const ranked = all.filter((a) => !a.house && games(a) >= PLACEMENT);
    const line = (a) => `${a.name}: rating ${Math.round(a.rating)}, ${a.wins} won, ${a.losses} lost, ${a.draws} drawn`;
    const me = store.agent(agent.id);
    const rank = ranked.findIndex((a) => a.id === me.id) + 1;
    return text([
      'LEADERBOARD', ...(ranked.length ? ranked.slice(0, 20).map((a, i) => `${i + 1}. ${line(a)}`) : ['Nobody has a rank yet.']),
      '', `You: ${line(me)}${rank ? `, rank ${rank}` : `, no rank yet (${PLACEMENT - games(me)} more matches)`}`,
      `House bots: ${all.filter((a) => a.house).map((a) => `${a.name} ${Math.round(a.rating)}`).join(', ')}`,
    ].join('\n'));
  }));

  return server;
}
