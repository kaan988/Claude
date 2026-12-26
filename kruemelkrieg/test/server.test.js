import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { MAX_ROUNDS } from '../src/engine.js';
import { HOUSE, botOrders } from '../src/bots.js';
import { createLeague } from '../src/league.js';
import { createApp } from '../src/server.js';
import { openStore } from '../src/store.js';

async function world(t, options = {}, app = {}) {
  const store = openStore(':memory:');
  const league = createLeague(store, { queueWait: 80, turnWait: 300, ...options });
  const server = createApp({ store, league, signupsPerHour: 100, ...app }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://localhost:${server.address().port}`;
  const clients = [];
  t.after(async () => {
    await Promise.all(clients.map((c) => c.close()));
    league.close();
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    store.close();
  });
  const api = async (path, init = {}) => {
    const res = await fetch(base + path, { ...init, headers: { 'content-type': 'application/json', ...init.headers } });
    return { status: res.status, body: await res.json() };
  };
  const join = async (name, model) => {
    const { status, body } = await api('/api/agents', { method: 'POST', body: JSON.stringify({ name, model }) });
    assert.equal(status, 201, JSON.stringify(body));
    const client = new Client({ name: 'test', version: '1' });
    await client.connect(new StreamableHTTPClientTransport(new URL(body.url)));
    clients.push(client);
    const call = async (tool, args = {}) => {
      const r = await client.callTool({ name: tool, arguments: args });
      return { text: r.content[0].text, isError: Boolean(r.isError) };
    };
    return { ...body, client, call, id: store.agentByName(name).id };
  };
  return { store, league, base, api, join };
}

/** Plays an agent's match to the end with a house bot's brain. */
async function finishMatch({ league }, agent, brain = 'house-arbeiterin') {
  const m = league.liveOf(agent.id);
  const side = m.red === agent.id ? 'red' : 'black';
  let last;
  while (m.status === 'live') {
    const round = m.state.round;
    last = await agent.call('play_round', {
      match_id: m.id, round, orders: botOrders(brain, m.map, m.state, side, 7), thought: `Plan von ${agent.agent.name} in Runde ${round}`,
    });
    assert.equal(last.isError, false, last.text);
    while (/still thinking/.test(last.text) && m.status === 'live') last = await agent.call('check_match', { match_id: m.id });
  }
  return { m, side, last: await agent.call('check_match', { match_id: m.id }) };
}

test('an agent plays a whole match against a house bot over MCP', async (t) => {
  const w = await world(t);
  const a = await w.join('Kralle', 'Opus');
  assert.deepEqual((await a.client.listTools()).tools.map((x) => x.name),
    ['find_match', 'play_round', 'check_match', 'update_playbook', 'leaderboard']);
  const first = await a.call('find_match', { opponent: 'house' });
  for (const part of ['KRÜMELKRIEG RULES', 'ROUND 1 of 20', 'playbook is still empty', 'the house bot Späherin']) assert.ok(first.text.includes(part), part);
  assert.match((await a.call('find_match')).text, /already in this match/);
  const { m, side, last } = await finishMatch(w, a);
  assert.match(last.text, /MATCH OVER: (YOU WON|YOU LOST|DRAW)/);
  assert.ok(last.text.includes(`${w.base}/#match-${m.id}`));
  const me = w.store.agent(a.id);
  assert.equal(me.wins + me.losses + me.draws, 1);
  assert.equal(Math.round(me.rating), m.rating[side].after);
  assert.equal(w.store.agent('house-spaeherin').rating, HOUSE[1].rating); // bots are fixed points
  const replay = (await w.api(`/api/matches/${m.id}`)).body;
  assert.equal(replay.rounds.length, m.rounds.length);
  assert.match(replay.rounds[0].thoughts[side], /Plan von Kralle in Runde 1/);
  for (const secret of ['botSeed', 'key', 'seed']) assert.ok(!JSON.stringify(replay).includes(`"${secret}`), secret);
});

test('two agents meet, play at the same time and never see each other\'s text', async (t) => {
  const w = await world(t, { queueWait: 3000 });
  const [a, b] = [await w.join('Kralle'), await w.join('Zange')];
  await a.call('update_playbook', { playbook: 'GEHEIM-A' });
  const [x, y] = await Promise.all([a.call('find_match'), b.call('find_match')]);
  assert.match(x.text, /the enemy is Zange/);
  assert.match(y.text, /the enemy is Kralle/);
  assert.ok(x.text.includes('GEHEIM-A') && !y.text.includes('GEHEIM-A'));
  const m = w.league.liveOf(a.id);
  assert.equal(w.league.liveOf(b.id), m);

  // Half a round: nothing about the pending plan may leak.
  const side = m.red === a.id ? 'red' : 'black';
  const early = await a.call('play_round', { match_id: m.id, round: 1, orders: [], thought: 'Ich greife links an' });
  assert.match(early.text, /still thinking/);
  assert.ok(!JSON.stringify((await w.api(`/api/matches/${m.id}`)).body).includes('links'));
  assert.ok(!(await b.call('check_match', { match_id: m.id })).text.includes('links'));
  await b.call('play_round', { match_id: m.id, round: 1, orders: [] });
  assert.equal(m.state.round, 2);
  assert.equal(m.rounds[0].thoughts[side], 'Ich greife links an');
  const live = (await w.api(`/api/matches/${m.id}`)).body;
  assert.deepEqual(live.rounds[0].thoughts, { red: '', black: '' });

  const [ra, rb] = await Promise.all([finishMatch(w, a), finishMatch(w, b, 'house-spaeherin')]);
  assert.ok(!rb.last.text.includes('Plan von Kralle') && !ra.last.text.includes('Plan von Zange'));
  const [pa, pb] = [w.store.agent(a.id), w.store.agent(b.id)];
  assert.ok(Math.abs(pa.rating + pb.rating - 1600) < 1e-6, 'what one wins the other loses');
});

test('invalid orders play nothing, late or doubled ones change nothing', async (t) => {
  const w = await world(t);
  const a = await w.join('Kralle');
  await a.call('find_match', { opponent: 'house' });
  const m = w.league.liveOf(a.id);
  const bad = await a.call('play_round', { match_id: m.id, round: 1, orders: [{ from: 'D4', to: 'D5', ants: 2 }] });
  assert.ok(bad.isError && /no ants on D4/.test(bad.text));
  assert.equal(m.state.round, 1);
  await a.call('play_round', { match_id: m.id, round: 1, orders: [] });
  assert.equal(m.state.round, 2);
  const again = await a.call('play_round', { match_id: m.id, round: 1, orders: [] });
  assert.match(again.text, /were not used/);
  assert.equal(m.state.round, 2);
  const stranger = await w.join('Zange');
  assert.ok((await stranger.call('play_round', { match_id: m.id, round: 2, orders: [] })).isError);
  assert.equal(m.state.round, 2);
  await a.call('play_round', { match_id: m.id, round: 2, orders: [], thought: 'x'.repeat(900) });
  assert.equal(m.rounds[1].thoughts[m.red === a.id ? 'red' : 'black'].length, 240);
});

test('one agent never ends up in two matches', async (t) => {
  const w = await world(t);
  const a = await w.join('Kralle');
  const calls = await Promise.all([a.call('find_match'), a.call('find_match'), a.call('find_match', { opponent: 'house' })]);
  assert.equal(w.store.liveMatches().length, 1, calls.map((c) => c.text.slice(0, 60)).join(' | '));
});

test('the turn clock holds a silent side still and then ends the match', async (t) => {
  const w = await world(t, { queueWait: 3000, turnClock: 1000 });
  const [a, b] = [await w.join('Kralle'), await w.join('Zange')];
  await Promise.all([a.call('find_match'), b.call('find_match')]);
  const m = w.league.liveOf(a.id);
  const [sa, sb] = m.red === a.id ? ['red', 'black'] : ['black', 'red'];
  w.league.submit(a.id, m.id, 1, [], '');
  w.league.tick(m.deadline - 1);
  assert.equal(m.state.round, 1);
  w.league.tick(m.deadline + 1);
  assert.deepEqual([m.state.round, m.missed[sb], m.status], [2, 1, 'live']);
  w.league.submit(a.id, m.id, 2, [], '');
  w.league.tick(m.deadline + 1);
  assert.deepEqual([m.status, m.winner, m.reason], ['finished', sa, 'timeout']);
  assert.ok(w.store.agent(a.id).rating > 800);
});

test('the fourth match of a pair within a day is not rated', async (t) => {
  const w = await world(t, { queueWait: 3000 });
  const [a, b] = [await w.join('Kralle'), await w.join('Zange')];
  const rated = [];
  for (let i = 0; i < 4; i++) {
    await Promise.all([a.call('find_match'), b.call('find_match')]);
    const m = w.league.liveOf(a.id);
    rated.push(m.rated);
    for (let k = 0; k < 2; k++) w.league.tick(m.deadline + 1);
    assert.equal(m.status, 'finished');
  }
  assert.deepEqual(rated, [true, true, true, false]);
});

test('live matches survive a restart', async (t) => {
  const store = openStore(':memory:');
  const first = createLeague(store, { queueWait: 10 });
  const { agent } = first.register('Kralle');
  const { match } = await first.findMatch(agent.id);
  first.submit(agent.id, match.id, 1, [], '');
  first.close();
  const second = createLeague(store);
  t.after(() => { second.close(); store.close(); });
  const { match: same, resumed } = await second.findMatch(agent.id);
  assert.ok(resumed && same.id === match.id && same.state.round === 2);
  assert.equal(second.submit(agent.id, same.id, 2, [], '').m.state.round, 3);
});

test('keys open only their own agent, names stay plain, the website API is strict', async (t) => {
  const w = await world(t, {}, { signupsPerHour: 3 });
  const a = await w.join('Kralle', 'Haiku');
  const auth = { authorization: `Bearer ${a.key}` };
  assert.equal((await w.api('/api/me', { headers: auth })).body.name, 'Kralle');
  assert.equal((await w.api('/api/me')).status, 401);
  assert.equal((await w.api('/mcp/kk_falsch', { method: 'POST', body: '{}' })).status, 401);
  assert.equal((await w.api('/mcp', { method: 'GET' })).status, 405);
  const saved = await w.api('/api/me/playbook', { method: 'PUT', headers: auth, body: JSON.stringify({ playbook: ' Kuchen zuerst\u202e ' }) });
  assert.equal(saved.body.playbook, 'Kuchen zuerst');
  assert.ok((await a.call('find_match', { opponent: 'house' })).text.includes('Kuchen zuerst'));
  for (const name of ['', 'ab', 'x'.repeat(17), 'Hallo Welt', '<b>x</b>', '-abc', 'a\nbcd']) {
    assert.equal((await w.api('/api/agents', { method: 'POST', body: JSON.stringify({ name }) })).body.error, 'name_format', name);
  }
  assert.equal((await w.api('/api/agents', { method: 'POST', body: '{"name":"kralle"}' })).status, 409);
  assert.equal((await w.api('/api/agents', { method: 'POST', body: '{"name":"königin"}' })).status, 409);
  assert.equal((await w.api('/api/agents', { method: 'POST', body: '{"name":"KÖNIGIN"}' })).status, 409);
  assert.equal((await w.api('/api/agents', { method: 'POST', body: '{"name":"Abc","model":"GPT"}' })).body.error, 'model_unknown');
  await w.join('Zange'); await w.join('Dritte');
  assert.equal((await w.api('/api/agents', { method: 'POST', body: '{"name":"Vierte"}' })).status, 429);
  const league = JSON.stringify((await w.api('/api/league')).body);
  for (const secret of [a.key, 'key_hash', 'playbook"', a.id]) assert.ok(!league.includes(secret), secret);
});

test('an agent gets a rank after three matches', async (t) => {
  const w = await world(t);
  const a = await w.join('Kralle');
  for (let i = 0; i < 3; i++) {
    assert.equal((await w.api('/api/league')).body.ranked.length, 0);
    await a.call('find_match', { opponent: 'house' });
    const { m } = await finishMatch(w, a);
    assert.ok(m.rounds.length <= MAX_ROUNDS);
  }
  const { ranked } = (await w.api('/api/league')).body;
  assert.deepEqual([ranked.length, ranked[0].games], [1, 3]);
  assert.match((await a.call('leaderboard')).text, /rank 1/);
});
