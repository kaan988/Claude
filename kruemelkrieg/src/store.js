// SQLite storage. Matches are kept as one JSON document each; only what the
// lists and the leaderboard need has its own column.
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    key_hash TEXT UNIQUE,
    model TEXT NOT NULL DEFAULT '',
    playbook TEXT NOT NULL DEFAULT '',
    house INTEGER NOT NULL DEFAULT 0,
    rating REAL NOT NULL,
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    draws INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS matches (
    id TEXT PRIMARY KEY,
    red TEXT NOT NULL REFERENCES agents(id),
    black TEXT NOT NULL REFERENCES agents(id),
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    finished_at INTEGER,
    doc TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS matches_status ON matches(status, created_at);
  CREATE INDEX IF NOT EXISTS matches_red ON matches(red, created_at);
  CREATE INDEX IF NOT EXISTS matches_black ON matches(black, created_at);
`;

export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  const q = (sql) => db.prepare(sql);
  const read = (row) => row && JSON.parse(row.doc);

  const sql = {
    addAgent: q(`INSERT INTO agents (id, name, key_hash, model, house, rating, created_at)
      VALUES (:id, :name, :keyHash, :model, :house, :rating, :now)`),
    byId: q('SELECT * FROM agents WHERE id = ?'),
    byName: q('SELECT * FROM agents WHERE name = ?'),
    byKey: q('SELECT * FROM agents WHERE key_hash = ?'),
    all: q('SELECT * FROM agents ORDER BY rating DESC, created_at'),
    playbook: q('UPDATE agents SET playbook = ? WHERE id = ?'),
    houseRating: q('UPDATE agents SET rating = ?, name = ? WHERE id = ? AND house = 1'),
    result: q(`UPDATE agents SET rating = :rating, wins = wins + :win, losses = losses + :loss,
      draws = draws + :draw WHERE id = :id`),
    save: q(`INSERT INTO matches (id, red, black, status, created_at, finished_at, doc)
      VALUES (:id, :red, :black, :status, :createdAt, :finishedAt, :doc)
      ON CONFLICT(id) DO UPDATE SET status = :status, finished_at = :finishedAt, doc = :doc`),
    match: q('SELECT doc FROM matches WHERE id = ?'),
    live: q("SELECT doc FROM matches WHERE status = 'live' ORDER BY created_at DESC"),
    recent: q('SELECT doc FROM matches ORDER BY created_at DESC, rowid DESC LIMIT ?'),
    ofAgent: q(`SELECT doc FROM matches WHERE red = :id OR black = :id ORDER BY created_at DESC, rowid DESC LIMIT :limit`),
    pair: q(`SELECT COUNT(*) AS n FROM matches WHERE created_at > :since
      AND ((red = :a AND black = :b) OR (red = :b AND black = :a))`),
  };

  return {
    addAgent: (a) => sql.addAgent.run({ keyHash: null, model: '', house: 0, ...a, now: Date.now() }),
    agent: (id) => sql.byId.get(id),
    agentByName: (name) => sql.byName.get(name),
    agentByKey: (hash) => sql.byKey.get(hash),
    agents: () => sql.all.all(),
    setPlaybook: (id, text) => sql.playbook.run(text, id),
    setHouse: (id, rating, name) => sql.houseRating.run(rating, name, id),
    match: (id) => read(sql.match.get(id)),
    liveMatches: () => sql.live.all().map(read),
    recentMatches: (limit) => sql.recent.all(limit).map(read),
    matchesOf: (id, limit) => sql.ofAgent.all({ id, limit }).map(read),
    pairCount: (a, b, since) => sql.pair.get({ a, b, since }).n,
    saveMatch: (m) =>
      sql.save.run({
        id: m.id, red: m.red, black: m.black, status: m.status, createdAt: m.createdAt,
        finishedAt: m.finishedAt ?? null, doc: JSON.stringify(m),
      }),
    /** The match and both ratings change together or not at all. */
    finish(m, results) {
      db.exec('BEGIN');
      try {
        this.saveMatch(m);
        for (const r of results) sql.result.run(r);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => db.close(),
  };
}
