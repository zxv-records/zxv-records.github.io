import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');

export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const TMP_DIR = path.join(DATA_DIR, 'tmp');
export const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

// Return BIGINT columns as plain numbers.
pg.types.setTypeParser(20, (value) => Number(value));

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'artist',
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS submissions (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  artist_name TEXT NOT NULL,
  real_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  song_title TEXT NOT NULL,
  genre TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT '',
  release_date TEXT NOT NULL DEFAULT '',
  explicit BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NOT NULL DEFAULT '',
  cp_line TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS collaborators (
  id BIGSERIAL PRIMARY KEY,
  submission_id BIGINT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  real_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  submission_id BIGINT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  size BIGINT NOT NULL,
  mime TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS announcements (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  ok BOOLEAN NOT NULL,
  error TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL
);
`;

let queryImpl;
let pool = null;

if (hasDatabaseUrl) {
  // Production: Neon Postgres.
  const url = process.env.DATABASE_URL;
  pool = new pg.Pool({
    connectionString: url,
    ssl: /neon\.tech|sslmode=require/i.test(url) ? { rejectUnauthorized: false } : false,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
  });
  // Neon closes idle connections. Without this listener an idle client error would crash the server.
  pool.on('error', (err) => {
    console.error('[db] idle connection error:', err.message);
  });
  queryImpl = (text, params) => pool.query(text, params);
} else {
  // Local development only (in-memory, resets on restart). Production uses Neon.
  const { newDb } = await import('pg-mem');
  const mem = newDb();
  const adapter = mem.adapters.createPg();
  const memPool = new adapter.Pool();
  queryImpl = (text, params) => memPool.query(text, params);
}

export async function query(text, params = []) {
  return queryImpl(text, params);
}

export async function initDb() {
  const statements = SCHEMA.split(';').map((s) => s.trim()).filter(Boolean);
  for (const statement of statements) {
    await queryImpl(statement);
  }
}
