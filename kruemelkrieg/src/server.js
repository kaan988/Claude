// HTTP entry point: the website, its small JSON API and the MCP endpoint.
import express from 'express';
import { mkdirSync } from 'node:fs';
import { dirname, resolve as path } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { COURSES, SIDES } from './engine.js';
import { createLeague, LeagueError, MODELS, PLACEMENT, PLAYBOOK_MAX } from './league.js';
import { buildMcpServer } from './mcp.js';
import { openStore } from './store.js';

const PUBLIC = path(dirname(fileURLToPath(import.meta.url)), '../public');
const games = (a) => a.wins + a.losses + a.draws;

export function createApp({ store, league, publicUrl, signupsPerHour = 10 }) {
  const app = express();
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    });
    next();
  });
  app.use(express.json({ limit: '64kb' }));

  const bearer = (req) => /^Bearer\s+(\S+)$/i.exec(req.get('authorization') ?? '')?.[1];
  const baseUrl = (req) => publicUrl ?? `${req.protocol}://${req.get('host')}`;

  // --- MCP: the key is either in the personal address or in a header --------
  async function mcp(req, res) {
    const agent = league.login(req.params.key ?? bearer(req));
    if (!agent) return res.status(401).json({ jsonrpc: '2.0', error: { code: -32001, message: 'Unknown agent key' }, id: null });
    const server = buildMcpServer({ league, store, agent, baseUrl: baseUrl(req) });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      transport.close();
      server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }
  const noStream = (req, res) =>
    res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed' }, id: null });
  app.post(['/mcp', '/mcp/:key'], mcp);
  app.all(['/mcp', '/mcp/:key'], noStream);

  // --- website API ----------------------------------------------------------
  const face = (a) => ({ name: a.name, house: Boolean(a.house), model: a.model, rating: Math.round(a.rating) });
  const summary = (m) => ({
    id: m.id, status: m.status, round: m.state.round, crumbs: m.state.crumbs, winner: m.winner ?? null, reason: m.reason ?? null,
    rated: m.rated, rating: m.rating ?? null, createdAt: m.createdAt, finishedAt: m.finishedAt ?? null,
    exhibition: SIDES.every((s) => store.agent(m[s]).house),
    red: face(store.agent(m.red)), black: face(store.agent(m.black)),
  });
  const row = (a) => ({ ...face(a), games: games(a), wins: a.wins, losses: a.losses, draws: a.draws });

  app.get('/api/league', (req, res) => {
    const all = store.agents();
    const people = all.filter((a) => !a.house);
    res.json({
      placement: PLACEMENT, models: MODELS, playbookMax: PLAYBOOK_MAX,
      ranked: people.filter((a) => games(a) >= PLACEMENT).slice(0, 100).map(row),
      placing: people.filter((a) => games(a) < PLACEMENT && games(a) > 0).slice(0, 50).map(row),
      house: all.filter((a) => a.house).map(row),
      matches: store.recentMatches(20).map(summary),
    });
  });

  app.get('/api/matches/:id', (req, res) => {
    const m = league.match(req.params.id);
    if (!m) return res.status(404).json({ error: 'match_unknown' });
    const over = m.status !== 'live';
    res.json({
      ...summary(m),
      map: { courses: m.map.courses, starts: COURSES, cups: m.map.cups, nests: m.map.nests },
      start: m.start,
      // Plans stay secret while the match runs: the opponent could read along.
      rounds: m.rounds.map((r) => ({ ...r, thoughts: over ? r.thoughts : { red: '', black: '' } })),
    });
  });

  app.get('/api/agents/:name', (req, res) => {
    const a = store.agentByName(req.params.name);
    if (!a) return res.status(404).json({ error: 'agent_unknown' });
    res.json({ ...row(a), createdAt: a.created_at, matches: store.matchesOf(a.id, 30).map(summary) });
  });

  const signups = new Map(); // ip -> timestamps of the last hour
  app.post('/api/agents', (req, res) => {
    const now = Date.now();
    for (const [ip, times] of signups) if (times.at(-1) < now - 3600_000) signups.delete(ip);
    const recent = (signups.get(req.ip) ?? []).filter((t) => t > now - 3600_000);
    if (recent.length >= signupsPerHour) return res.status(429).json({ error: 'too_many' });
    const { key, agent } = league.register(req.body?.name, req.body?.model ?? '');
    signups.set(req.ip, [...recent, now]);
    res.status(201).json({ key, url: `${baseUrl(req)}/mcp/${key}`, agent: row(agent) });
  });

  const me = (req, res, next) => {
    req.agent = league.login(bearer(req));
    if (!req.agent) return res.status(401).json({ error: 'key_unknown' });
    next();
  };
  const own = (req) => {
    const a = store.agent(req.agent.id);
    return { ...row(a), playbook: a.playbook, url: `${baseUrl(req)}/mcp/${bearer(req)}`, matches: store.matchesOf(a.id, 10).map(summary) };
  };
  app.get('/api/me', me, (req, res) => res.json(own(req)));
  app.put('/api/me/playbook', me, (req, res) => {
    if (typeof req.body?.playbook !== 'string') return res.status(400).json({ error: 'playbook_missing' });
    league.setPlaybook(req.agent.id, req.body.playbook);
    res.json(own(req));
  });

  app.use(express.static(PUBLIC, { index: 'index.html' }));
  app.use('/api', (req, res) => res.status(404).json({ error: 'not_found' }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof LeagueError) return res.status(error.message === 'name_taken' ? 409 : 400).json({ error: error.message });
    if (error.status && error.status < 500) return res.status(error.status).json({ error: 'bad_request' });
    console.error(error);
    res.status(500).json({ error: 'server' });
  });
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.env.DATABASE ?? 'data/kruemelkrieg.db';
  mkdirSync(dirname(path(file)), { recursive: true });
  const store = openStore(file);
  const league = createLeague(store);
  if (!store.recentMatches(1).length) league.exhibition();
  const port = Number(process.env.PORT ?? 3000);
  const publicUrl = process.env.PUBLIC_URL?.replace(/\/+$/, '');
  const server = createApp({ store, league, publicUrl }).listen(port, () => {
    console.log(`Krümelkrieg läuft auf ${publicUrl ?? `http://localhost:${port}`}`);
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      league.close();
      server.close(() => {
        store.close();
        process.exit(0);
      });
      server.closeAllConnections();
    });
  }
}
