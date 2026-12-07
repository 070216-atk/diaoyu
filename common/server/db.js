import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new DatabaseSync(config.dbPath);

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  salt          TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS saves (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data_json  TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS warehouse_items (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fish_id   TEXT NOT NULL,
  name      TEXT NOT NULL,
  map_id    TEXT NOT NULL,
  rarity    TEXT NOT NULL,
  weight    INTEGER NOT NULL,
  price     INTEGER NOT NULL,
  status    TEXT NOT NULL DEFAULT 'stored',
  caught_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_warehouse_user ON warehouse_items(user_id, status);

CREATE TABLE IF NOT EXISTS collection (
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fish_id         TEXT NOT NULL,
  count           INTEGER NOT NULL DEFAULT 0,
  max_weight      INTEGER NOT NULL DEFAULT 0,
  max_price       INTEGER NOT NULL DEFAULT 0,
  first_caught_at TEXT,
  PRIMARY KEY (user_id, fish_id)
);

CREATE TABLE IF NOT EXISTS daily_visitors (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date         TEXT NOT NULL,
  animal_id    TEXT NOT NULL,
  require_json TEXT NOT NULL,
  reward_json  TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'open',
  UNIQUE (user_id, date, animal_id)
);

CREATE TABLE IF NOT EXISTS catch_logs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fish_id    TEXT NOT NULL,
  weight     INTEGER NOT NULL,
  price      INTEGER NOT NULL,
  map_id     TEXT NOT NULL,
  source     TEXT NOT NULL DEFAULT 'normal',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_catch_user ON catch_logs(user_id, created_at);
`;

export function initDb() {
  db.exec(SCHEMA);
  return db;
}
