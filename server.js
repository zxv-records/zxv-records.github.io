import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { makeZip } from './lib/zip.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
try {
  process.loadEnvFile(path.join(__dirname, '.env'));
} catch {
  // no .env file: use real environment variables
}

const PORT = Number(process.env.PORT) > 0 ? Number(process.env.PORT) : 3000;
const HOST = process.env.HOST || (process.env.RENDER ? '0.0.0.0' : '127.0.0.1');
const OWNER_EMAIL = String(process.env.OWNER_EMAIL || 'zxvrecords07official@gmail.com').trim().toLowerCase();

// Extra accounts from EXTRA_ACCOUNTS="email|password|name|role;email|password|name|role".
// Role is "owner" or "artist" (default "artist"). These accounts are created or synced on start.
const EXTRA_ACCOUNTS = String(process.env.EXTRA_ACCOUNTS || '')
  .split(';')
  .map((entry) => entry.trim())
  .filter(Boolean)
  .map((entry) => {
    const [email = '', password = '', name = '', role = 'artist'] = entry.split('|');
    return {
      email: email.trim().toLowerCase(),
      password: password.trim(),
      name: name.trim() || email.trim(),
      role: role.trim().toLowerCase() === 'owner' ? 'owner' : 'artist',
    };
  })
  .filter((acct) => acct.email && acct.password);
const RESERVED_EMAILS = new Set([OWNER_EMAIL, ...EXTRA_ACCOUNTS.map((acct) => acct.email)]);
const DISCORD_INVITE_URL = process.env.DISCORD_INVITE_URL || 'https://discord.gg/5DrEKyrQg';

// Google sign-in (OAuth 2.0). Set both to turn on "Continue with Google".
const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || '').trim();
const GOOGLE_CLIENT_SECRET = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
const GOOGLE_LOGIN_ENABLED = Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);

// Discord bot: posts announcements to a channel. Token stays in server env only.
const DISCORD_BOT_TOKEN = (process.env.DISCORD_BOT_TOKEN || '').trim();
const DISCORD_API = 'https://discord.com/api/v10';
const CHANNEL_ID_RE = /^\d{15,25}$/;

const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
const MAX_AUDIO_FILES = 12;
const SESSION_DAYS = 30;
const WEBHOOK_RE = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+\/?$/i;

const { query, initDb, UPLOAD_DIR, TMP_DIR, hasDatabaseUrl } = await import('./db.js');

// ---------- helpers ----------

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const str = (value) => (typeof value === 'string' ? value.trim() : '');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const a = crypto.scryptSync(password, salt, 64);
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    try {
      out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      // ignore bad cookie
    }
  }
  return out;
}

function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = Date.now() + SESSION_DAYS * 864e5;
  return query('INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)', [token, userId, expires])
    .then(() => {
      const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
      res.setHeader('set-cookie', `zxv_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`);
    });
}

async function getSessionUser(req) {
  const token = parseCookies(req.headers.cookie).zxv_session;
  if (!token) return null;
  const { rows } = await query(
    `SELECT s.expires_at, u.id, u.name, u.email, u.role
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = $1`,
    [token],
  );
  if (!rows.length) return null;
  const row = rows[0];
  if (Number(row.expires_at) < Date.now()) {
    await query('DELETE FROM sessions WHERE token = $1', [token]);
    return null;
  }
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}

function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please log in first.' });
  next();
}

function requireOwner(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please log in first.' });
  if (req.user.role !== 'owner') return res.status(403).json({ error: 'Owner access only.' });
  next();
}

function fixFileName(name) {
  if (!name) return '';
  try {
    const decoded = Buffer.from(name, 'latin1').toString('utf8');
    return decoded.includes('\uFFFD') ? name : decoded;
  } catch {
    return name;
  }
}

function contentDisposition(name) {
  const clean = String(name || 'download');
  const ascii = clean.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_') || 'download';
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(clean)}`;
}

function slug(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'release';
}

function csvCell(value) {
  const s = String(value ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function cpLineForNow() {
  return `℗ & © ${new Date().getFullYear()} ZXV RECORDS. All rights reserved.`;
}

// Label accounts always get the owner role, whatever login method they use.
function roleForEmail(email) {
  const e = String(email || '').trim().toLowerCase();
  if (!e) return null;
  if (e === OWNER_EMAIL) return 'owner';
  const extra = EXTRA_ACCOUNTS.find((acct) => acct.email === e);
  return extra ? extra.role : null;
}

function baseUrl(req) {
  return `${req.protocol}://${req.get('host')}`;
}

function googleRedirectUri(req) {
  return (process.env.GOOGLE_REDIRECT_URI || '').trim() || `${baseUrl(req)}/api/auth/google/callback`;
}

async function getSetting(key) {
  const { rows } = await query('SELECT value FROM settings WHERE key = $1', [key]);
  return rows[0]?.value || '';
}

async function setSetting(key, value) {
  if (!value) {
    await query('DELETE FROM settings WHERE key = $1', [key]);
    return;
  }
  const { rows } = await query('SELECT key FROM settings WHERE key = $1', [key]);
  if (rows.length) await query('UPDATE settings SET value = $1 WHERE key = $2', [value, key]);
  else await query('INSERT INTO settings (key, value) VALUES ($1, $2)', [key, value]);
}

async function ensureOwner() {
  const ownerPassword = process.env.OWNER_PASSWORD || '';
  const { rows } = await query('SELECT id, password_hash, role FROM users WHERE lower(email) = lower($1)', [OWNER_EMAIL]);
  if (!rows.length) {
    const pw = ownerPassword || crypto.randomBytes(9).toString('base64url');
    await query(
      'INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES ($1,$2,$3,$4,$5,$6)',
      [crypto.randomUUID(), 'ZXV Records Owner', OWNER_EMAIL, hashPassword(pw), 'owner', Date.now()],
    );
    if (!ownerPassword) {
      console.log('\n[owner] Owner account created.');
      console.log(`[owner] Email: ${OWNER_EMAIL}`);
      console.log(`[owner] Password: ${pw}`);
      console.log('[owner] Set OWNER_PASSWORD in your env to pick your own password.\n');
    }
  } else if (rows[0].role !== 'owner' || (ownerPassword && !verifyPassword(ownerPassword, rows[0].password_hash))) {
    const hash = ownerPassword ? hashPassword(ownerPassword) : rows[0].password_hash;
    await query("UPDATE users SET role = 'owner', password_hash = $1 WHERE id = $2", [hash, rows[0].id]);
  }
}

async function ensureExtraAccounts() {
  for (const acct of EXTRA_ACCOUNTS) {
    const { rows } = await query('SELECT id, role FROM users WHERE lower(email) = lower($1)', [acct.email]);
    if (!rows.length) {
      await query(
        'INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES ($1,$2,$3,$4,$5,$6)',
        [crypto.randomUUID(), acct.name, acct.email, hashPassword(acct.password), acct.role, Date.now()],
      );
      console.log(`[accounts] Created ${acct.role} account: ${acct.email}`);
    } else {
      await query('UPDATE users SET name = $1, role = $2, password_hash = $3 WHERE id = $4', [
        acct.name,
        acct.role,
        hashPassword(acct.password),
        rows[0].id,
      ]);
    }
  }
}

// ---------- app ----------

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, TMP_DIR),
    filename: (req, file, cb) => cb(null, crypto.randomUUID()),
  }),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: MAX_AUDIO_FILES + 1, fields: 40, fieldSize: 1024 * 1024 },
});
const uploadFields = upload.fields([
  { name: 'audio', maxCount: MAX_AUDIO_FILES },
  { name: 'cover', maxCount: 1 },
]);

app.use(express.json({ limit: '1mb' }));

// Attach the logged in user (if any) to every API request.
app.use('/api', async (req, res, next) => {
  try {
    req.user = await getSessionUser(req);
    next();
  } catch (err) {
    next(err);
  }
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/config', (req, res) => {
  res.json({ discord_invite: DISCORD_INVITE_URL, google_login: GOOGLE_LOGIN_ENABLED, year: new Date().getFullYear() });
});

// ---------- auth ----------

app.post('/api/auth/signup', wrap(async (req, res) => {
  const name = str(req.body?.name);
  const email = str(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name) throw new HttpError(400, 'Enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.');
  if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters.');
  if (RESERVED_EMAILS.has(email)) throw new HttpError(400, 'This email is a label account. Log in instead.');

  const { rows } = await query('SELECT id FROM users WHERE lower(email) = lower($1)', [email]);
  if (rows.length) throw new HttpError(409, 'An account with this email already exists. Log in instead.');

  const id = crypto.randomUUID();
  await query(
    'INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES ($1,$2,$3,$4,$5,$6)',
    [id, name, email, hashPassword(password), 'artist', Date.now()],
  );
  await startSession(res, id);
  res.status(201).json({ user: { id, name, email, role: 'artist' } });
}));

app.post('/api/auth/login', wrap(async (req, res) => {
  const email = str(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const { rows } = await query('SELECT id, name, email, role, password_hash FROM users WHERE lower(email) = lower($1)', [email]);
  if (!rows.length || !verifyPassword(password, rows[0].password_hash)) {
    throw new HttpError(401, 'Wrong email or password.');
  }
  const u = rows[0];
  await startSession(res, u.id);
  res.json({ user: { id: u.id, name: u.name, email: u.email, role: u.role } });
}));

app.post('/api/auth/logout', wrap(async (req, res) => {
  const token = parseCookies(req.headers.cookie).zxv_session;
  if (token) await query('DELETE FROM sessions WHERE token = $1', [token]);
  res.setHeader('set-cookie', 'zxv_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
}));

// ---------- Google sign-in ----------

app.get('/api/auth/google', (req, res) => {
  if (!GOOGLE_LOGIN_ENABLED) return res.redirect('/#/login?error=google_not_configured');
  const state = crypto.randomBytes(24).toString('hex');
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('set-cookie', `zxv_oauth_state=${state}; HttpOnly; Path=/; SameSite=Lax; Max-Age=600${secure}`);
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(req),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

app.get('/api/auth/google/callback', async (req, res) => {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  const fail = (code) => {
    res.setHeader('set-cookie', `zxv_oauth_state=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`);
    return res.redirect(`/#/login?error=${code}`);
  };
  try {
    if (!GOOGLE_LOGIN_ENABLED) return fail('google_not_configured');
    if (req.query.error) return fail(req.query.error === 'access_denied' ? 'google_denied' : 'google_failed');
    const state = str(req.query.state);
    const cookieState = parseCookies(req.headers.cookie).zxv_oauth_state || '';
    const code = str(req.query.code);
    if (!state || !cookieState || state !== cookieState) return fail('google_state');
    if (!code) return fail('google_failed');

    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      signal: AbortSignal.timeout(12000),
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: googleRedirectUri(req),
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenResp.ok) return fail('google_failed');
    const tokenJson = await tokenResp.json().catch(() => ({}));
    if (!tokenJson.access_token) return fail('google_failed');

    const infoResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { authorization: `Bearer ${tokenJson.access_token}` },
      signal: AbortSignal.timeout(12000),
    });
    if (!infoResp.ok) return fail('google_failed');
    const info = await infoResp.json().catch(() => ({}));
    const email = str(info.email).toLowerCase();
    if (!email || info.email_verified === false) return fail('google_email');
    const name = str(info.name) || email.split('@')[0];

    const labelRole = roleForEmail(email);
    const { rows } = await query('SELECT id, role FROM users WHERE lower(email) = lower($1)', [email]);
    let userId;
    let role;
    if (rows.length) {
      userId = rows[0].id;
      role = labelRole || rows[0].role || 'artist';
      if (role !== rows[0].role) await query('UPDATE users SET role = $1 WHERE id = $2', [role, userId]);
    } else {
      userId = crypto.randomUUID();
      role = labelRole || 'artist';
      // Google accounts have no password. Store a random hash that no one knows.
      await query(
        'INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES ($1,$2,$3,$4,$5,$6)',
        [userId, name, email, hashPassword(crypto.randomBytes(24).toString('hex')), role, Date.now()],
      );
    }

    await startSession(res, userId);
    res.setHeader('set-cookie', [secure ? `zxv_oauth_state=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}` : 'zxv_oauth_state=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0', res.getHeader('set-cookie')].flat());
    return res.redirect(role === 'owner' ? '/#/owner' : '/#/submit');
  } catch (err) {
    console.error('[google] login error:', err?.message || err);
    return fail('google_failed');
  }
});

app.get('/api/me', (req, res) => {
  res.json({ user: req.user || null });
});

// ---------- releases (artist) ----------

app.post('/api/submissions', requireUser, uploadFields, wrap(async (req, res) => {
  const audioFiles = req.files?.audio || [];
  const coverFiles = req.files?.cover || [];
  const allTmp = [...audioFiles, ...coverFiles];
  const moved = [];
  const cleanupTmp = async () => {
    for (const f of allTmp) {
      try { await fsp.unlink(f.path); } catch { /* already moved or removed */ }
    }
  };

  try {
    const body = req.body || {};
    const artistName = str(body.artist_name);
    const realName = str(body.real_name);
    const contactEmail = str(body.contact_email) || req.user.email;
    const songTitle = str(body.song_title);
    const genre = str(body.genre) || 'Other';
    const language = str(body.language);
    const releaseDate = str(body.release_date);
    const notes = str(body.notes).slice(0, 5000);
    const explicit = ['1', 'true', 'yes', 'on'].includes(String(body.explicit || '').toLowerCase());

    if (!artistName) throw new HttpError(400, 'Enter your artist or stage name.');
    if (realName.length < 2) throw new HttpError(400, 'Enter your real name. It is required for distribution.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) throw new HttpError(400, 'Enter a valid contact email.');
    if (!songTitle) throw new HttpError(400, 'Enter your song title.');
    if (!audioFiles.length) throw new HttpError(400, 'Add at least one audio file. Any format is accepted.');
    if (!coverFiles.length) throw new HttpError(400, 'Add a cover art image. Any format is accepted.');

    let collaborators;
    try {
      collaborators = JSON.parse(body.collaborators || '[]');
    } catch {
      throw new HttpError(400, 'The collaborator list is invalid.');
    }
    if (!Array.isArray(collaborators)) throw new HttpError(400, 'The collaborator list is invalid.');
    collaborators = collaborators
      .map((c) => ({ name: str(c?.name), real_name: str(c?.real_name), role: str(c?.role), email: str(c?.email) }))
      .filter((c) => c.name || c.real_name || c.role || c.email);
    for (const c of collaborators) {
      if (!c.name) throw new HttpError(400, 'Every collaborator needs a name.');
      if (c.real_name.length < 2) throw new HttpError(400, `Add the real name for collaborator "${c.name}". It is required.`);
    }

    // The C & P line is always set by the label. Client values are ignored.
    const cpLine = cpLineForNow();
    const now = Date.now();

    const { rows } = await query(
      `INSERT INTO submissions
        (user_id, artist_name, real_name, contact_email, song_title, genre, language, release_date, explicit, notes, cp_line, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [req.user.id, artistName, realName, contactEmail, songTitle, genre, language, releaseDate, explicit, notes, cpLine, now],
    );
    const submissionId = Number(rows[0].id);

    try {
      const dir = path.join(UPLOAD_DIR, String(submissionId));
      await fsp.mkdir(dir, { recursive: true });

      const toStore = [
        ...audioFiles.map((f) => ({ kind: 'audio', file: f })),
        ...coverFiles.map((f) => ({ kind: 'cover', file: f })),
      ];
      for (const { kind, file } of toStore) {
        const fileId = crypto.randomUUID();
        const dest = path.join(dir, fileId);
        await fsp.rename(file.path, dest);
        moved.push(dest);
        const originalName = fixFileName(file.originalname) || (kind === 'cover' ? 'cover' : 'audio');
        await query(
          'INSERT INTO files (id, submission_id, kind, original_name, stored_name, size, mime, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
          [fileId, submissionId, kind, originalName, fileId, Number(file.size), file.mimetype || 'application/octet-stream', Date.now()],
        );
      }
      for (const c of collaborators) {
        await query(
          'INSERT INTO collaborators (submission_id, name, real_name, role, email) VALUES ($1,$2,$3,$4,$5)',
          [submissionId, c.name, c.real_name, c.role || 'Collaborator', c.email],
        );
      }
    } catch (err) {
      await query('DELETE FROM submissions WHERE id = $1', [submissionId]);
      for (const p of moved) await fsp.unlink(p).catch(() => {});
      throw err;
    }

    res.status(201).json({ id: submissionId, cp_line: cpLine });
  } catch (err) {
    await cleanupTmp();
    throw err;
  }
}));

app.get('/api/submissions/my', requireUser, wrap(async (req, res) => {
  const { rows: subs } = await query('SELECT * FROM submissions WHERE user_id = $1 ORDER BY created_at DESC', [req.user.id]);
  const out = [];
  for (const s of subs) {
    const id = Number(s.id);
    const { rows: cols } = await query('SELECT name, real_name, role, email FROM collaborators WHERE submission_id = $1 ORDER BY id', [id]);
    const { rows: files } = await query('SELECT id, kind, original_name, size FROM files WHERE submission_id = $1 ORDER BY created_at', [id]);
    out.push({
      id,
      song_title: s.song_title,
      artist_name: s.artist_name,
      real_name: s.real_name,
      genre: s.genre,
      language: s.language,
      release_date: s.release_date,
      explicit: s.explicit,
      notes: s.notes,
      cp_line: s.cp_line,
      created_at: Number(s.created_at),
      collaborators: cols,
      files: files.map((f) => ({ id: f.id, kind: f.kind, original_name: f.original_name, size: Number(f.size) })),
    });
  }
  res.json({ submissions: out });
}));

// ---------- owner ----------

async function loadOwnerData() {
  const { rows: subs } = await query(
    'SELECT s.*, u.email AS user_email FROM submissions s JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC',
  );
  const { rows: cols } = await query('SELECT * FROM collaborators ORDER BY id');
  const { rows: files } = await query('SELECT id, submission_id, kind, original_name, size, mime FROM files ORDER BY created_at');
  const { rows: artistCount } = await query("SELECT COUNT(*)::int AS n FROM users WHERE role = 'artist'");
  const { rows: submittedArtistCount } = await query('SELECT COUNT(DISTINCT user_id)::int AS n FROM submissions');

  const colMap = new Map();
  for (const c of cols) {
    const key = Number(c.submission_id);
    if (!colMap.has(key)) colMap.set(key, []);
    colMap.get(key).push({ name: c.name, real_name: c.real_name, role: c.role, email: c.email });
  }
  const fileMap = new Map();
  for (const f of files) {
    const key = Number(f.submission_id);
    if (!fileMap.has(key)) fileMap.set(key, []);
    fileMap.get(key).push({ id: f.id, kind: f.kind, original_name: f.original_name, size: Number(f.size), mime: f.mime });
  }

  const submissions = subs.map((s) => {
    const id = Number(s.id);
    return {
      id,
      song_title: s.song_title,
      artist_name: s.artist_name,
      real_name: s.real_name,
      contact_email: s.contact_email,
      user_email: s.user_email,
      genre: s.genre,
      language: s.language,
      release_date: s.release_date,
      explicit: s.explicit,
      notes: s.notes,
      cp_line: s.cp_line,
      created_at: Number(s.created_at),
      collaborators: colMap.get(id) || [],
      files: (fileMap.get(id) || []).map((f) => ({ ...f, url: `/api/owner/files/${f.id}` })),
      zip_url: `/api/owner/submissions/${id}/zip`,
    };
  });

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const audioCount = files.filter((f) => f.kind === 'audio').length;

  return {
    stats: {
      submissions: submissions.length,
      artists: Number(artistCount[0]?.n || 0),
      submitted_artists: Number(submittedArtistCount[0]?.n || 0),
      audio_files: audioCount,
      cover_files: files.length - audioCount,
      this_month: submissions.filter((s) => s.created_at >= monthStart.getTime()).length,
    },
    submissions,
  };
}

app.get('/api/owner/submissions', requireOwner, wrap(async (req, res) => {
  res.json(await loadOwnerData());
}));

app.get('/api/owner/files/:id', requireOwner, wrap(async (req, res) => {
  const { rows } = await query('SELECT * FROM files WHERE id = $1', [req.params.id]);
  if (!rows.length) throw new HttpError(404, 'File not found.');
  const f = rows[0];
  const full = path.join(UPLOAD_DIR, String(f.submission_id), f.stored_name);
  if (!fs.existsSync(full)) throw new HttpError(404, 'This file is missing on the server.');
  res.setHeader('content-type', f.mime || 'application/octet-stream');
  res.setHeader('content-length', String(f.size));
  res.setHeader('content-disposition', contentDisposition(f.original_name));
  res.setHeader('cache-control', 'private, no-store');
  fs.createReadStream(full).pipe(res);
}));

app.get('/api/owner/submissions/:id/zip', requireOwner, wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw new HttpError(400, 'Bad release id.');
  const { rows: subs } = await query(
    'SELECT s.*, u.email AS user_email FROM submissions s JOIN users u ON u.id = s.user_id WHERE s.id = $1',
    [id],
  );
  if (!subs.length) throw new HttpError(404, 'Release not found.');
  const s = subs[0];
  const { rows: cols } = await query('SELECT * FROM collaborators WHERE submission_id = $1 ORDER BY id', [id]);
  const { rows: files } = await query('SELECT * FROM files WHERE submission_id = $1 ORDER BY created_at', [id]);

  const used = new Set();
  const entries = [];
  for (const f of files) {
    const full = path.join(UPLOAD_DIR, String(id), f.stored_name);
    if (!fs.existsSync(full)) continue;
    const base = String(f.original_name || '').replace(/[\\/:*?"<>|]/g, '_') || (f.kind === 'cover' ? 'cover' : 'audio');
    let name = `${f.kind}/${base}`;
    let n = 2;
    while (used.has(name)) {
      name = `${f.kind}/${n} - ${base}`;
      n += 1;
    }
    used.add(name);
    entries.push({ name, data: await fsp.readFile(full) });
  }

  const lines = [
    `ZXV RECORDS — RELEASE SUBMISSION #${id}`,
    `Submitted: ${new Date(Number(s.created_at)).toISOString()}`,
    '',
    'ARTIST DETAILS',
    `Artist name: ${s.artist_name}`,
    `Real name: ${s.real_name}`,
    `Contact email: ${s.contact_email}`,
    `Account email: ${s.user_email || ''}`,
    '',
    'RELEASE DETAILS',
    `Song title: ${s.song_title}`,
    `Genre: ${s.genre || '-'}`,
    `Language: ${s.language || '-'}`,
    `Release date: ${s.release_date || 'Not set'}`,
    `Explicit: ${s.explicit ? 'Yes' : 'No'}`,
    `Rights line: ${s.cp_line}`,
    '',
    'COLLABORATORS',
    ...(cols.length
      ? cols.map((c) => `- ${c.name} | Real name: ${c.real_name} | Role: ${c.role || '-'} | Email: ${c.email || '-'}`)
      : ['(none)']),
    '',
    'FILES',
    ...files.map((f) => `- ${f.kind}: ${f.original_name} (${Number(f.size)} bytes)`),
    '',
    'NOTES',
    s.notes || '(none)',
    '',
  ];
  entries.push({ name: 'details.txt', data: Buffer.from(lines.join('\n'), 'utf8') });

  const zip = makeZip(entries);
  res.setHeader('content-type', 'application/zip');
  res.setHeader('content-length', String(zip.length));
  res.setHeader('content-disposition', contentDisposition(`zxv-release-${id}-${slug(s.song_title)}.zip`));
  res.end(zip);
}));

app.get('/api/owner/submissions.csv', requireOwner, wrap(async (req, res) => {
  const data = await loadOwnerData();
  const header = [
    'Reference', 'Submitted', 'Song title', 'Genre', 'Language', 'Release date', 'Explicit',
    'Artist name', 'Real name', 'Contact email', 'Account email',
    'Collaborators (name / real name / role)', 'Audio files', 'Cover art', 'C & P line', 'Notes',
  ];
  const lines = [header.map(csvCell).join(',')];
  for (const s of data.submissions) {
    const audio = s.files.filter((f) => f.kind === 'audio').map((f) => f.original_name).join('; ');
    const cover = s.files.filter((f) => f.kind === 'cover').map((f) => f.original_name).join('; ');
    const collabs = s.collaborators.map((c) => `${c.name} / ${c.real_name} / ${c.role || '-'}`).join('; ');
    lines.push([
      s.id,
      new Date(s.created_at).toISOString(),
      s.song_title,
      s.genre,
      s.language,
      s.release_date,
      s.explicit ? 'Yes' : 'No',
      s.artist_name,
      s.real_name,
      s.contact_email,
      s.user_email,
      collabs,
      audio,
      cover,
      s.cp_line,
      s.notes,
    ].map(csvCell).join(','));
  }
  const csv = '\uFEFF' + lines.join('\r\n') + '\r\n';
  res.setHeader('content-type', 'text/csv; charset=utf-8');
  res.setHeader('content-disposition', contentDisposition('zxv-submissions.csv'));
  res.end(csv);
}));

// ---------- announcements (owner) ----------

async function getDiscordInfo() {
  const savedChannel = await getSetting('discord_channel_id');
  const envChannel = (process.env.DISCORD_CHANNEL_ID || '').trim();
  const savedName = await getSetting('discord_channel_name');
  const savedWebhook = await getSetting('discord_webhook_url');
  const envWebhook = (process.env.DISCORD_WEBHOOK_URL || '').trim();
  return {
    bot_configured: Boolean(DISCORD_BOT_TOKEN),
    channel_id: savedChannel || envChannel,
    channel_name: savedChannel ? savedName : '',
    channel_source: savedChannel ? 'dashboard' : envChannel ? 'env' : null,
    webhook_configured: Boolean(savedWebhook || envWebhook),
    webhook_source: savedWebhook ? 'dashboard' : envWebhook ? 'env' : null,
  };
}

async function discordBotFetch(pathname, options = {}) {
  try {
    const response = await fetch(`${DISCORD_API}${pathname}`, {
      ...options,
      signal: AbortSignal.timeout(12000),
      headers: { authorization: `Bot ${DISCORD_BOT_TOKEN}`, 'content-type': 'application/json', ...(options.headers || {}) },
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      // no JSON body
    }
    if (!response.ok) {
      let reason = data?.message || `Discord returned ${response.status}`;
      if (response.status === 401) reason = 'the bot token is wrong or was reset';
      else if (response.status === 403) reason = 'the bot is not in that server or cannot post in that channel';
      else if (response.status === 404) reason = 'the channel does not exist or the bot cannot see it';
      return { ok: false, status: response.status, error: reason, data };
    }
    return { ok: true, status: response.status, data };
  } catch {
    return { ok: false, status: 0, error: 'could not reach Discord. Check the internet connection and try again.', data: null };
  }
}

app.get('/api/owner/settings', requireOwner, wrap(async (req, res) => {
  res.json(await getDiscordInfo());
}));

app.post('/api/owner/settings', requireOwner, wrap(async (req, res) => {
  const body = req.body || {};

  if (Object.prototype.hasOwnProperty.call(body, 'channel_id')) {
    const id = str(body.channel_id);
    if (!id) {
      await setSetting('discord_channel_id', '');
      await setSetting('discord_channel_name', '');
    } else {
      if (!CHANNEL_ID_RE.test(id)) {
        throw new HttpError(400, 'That does not look like a Discord channel ID. It is a long number, like 1234567890123456789.');
      }
      if (!DISCORD_BOT_TOKEN) {
        throw new HttpError(400, 'The Discord bot token is not set on the server. Add DISCORD_BOT_TOKEN to the server environment first.');
      }
      const check = await discordBotFetch(`/channels/${id}`);
      if (!check.ok) throw new HttpError(400, `The bot could not open that channel: ${check.error}.`);
      await setSetting('discord_channel_id', id);
      await setSetting('discord_channel_name', str(check.data?.name));
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'webhook_url')) {
    const url = str(body.webhook_url);
    if (url && !WEBHOOK_RE.test(url)) {
      throw new HttpError(400, 'That is not a Discord webhook URL. It should start with https://discord.com/api/webhooks/');
    }
    await setSetting('discord_webhook_url', url);
  }

  res.json(await getDiscordInfo());
}));

app.get('/api/owner/announcements', requireOwner, wrap(async (req, res) => {
  const { rows } = await query('SELECT id, title, message, ok, error, created_at FROM announcements ORDER BY id DESC LIMIT 50');
  res.json({
    announcements: rows.map((a) => ({
      id: Number(a.id),
      title: a.title,
      message: a.message,
      ok: Boolean(a.ok),
      error: a.error,
      created_at: Number(a.created_at),
    })),
  });
}));

app.post('/api/owner/announce', requireOwner, wrap(async (req, res) => {
  const title = str(req.body?.title).slice(0, 200);
  const message = str(req.body?.message);
  if (!message) throw new HttpError(400, 'Write an announcement first.');
  const content = title ? `**${title}**\n\n${message}` : message;
  if (content.length > 1900) throw new HttpError(400, 'Announcement is too long. Keep it under 1900 characters.');

  const savedChannel = await getSetting('discord_channel_id');
  const channelId = (savedChannel || process.env.DISCORD_CHANNEL_ID || '').trim();
  const savedWebhook = await getSetting('discord_webhook_url');
  const webhookUrl = (savedWebhook || process.env.DISCORD_WEBHOOK_URL || '').trim();
  const useBot = Boolean(DISCORD_BOT_TOKEN && CHANNEL_ID_RE.test(channelId));
  const useWebhook = !useBot && Boolean(webhookUrl);

  if (!useBot && !useWebhook) {
    if (!DISCORD_BOT_TOKEN) {
      throw new HttpError(400, 'The Discord bot is not set up on the server yet. Add DISCORD_BOT_TOKEN and the announcement channel ID first.');
    }
    throw new HttpError(400, 'Add your Discord announcement channel ID first.');
  }

  let ok = false;
  let error = '';
  if (useBot) {
    // Post as the ZXV Records bot.
    const result = await discordBotFetch(`/channels/${channelId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    });
    if (result.ok) ok = true;
    else error = `The Discord bot could not post: ${result.error}.`;
  } else {
    if (!WEBHOOK_RE.test(webhookUrl)) throw new HttpError(400, 'The saved Discord webhook URL is not valid.');
    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        signal: AbortSignal.timeout(12000),
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'ZXV RECORDS', content }),
      });
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        error = `Discord returned ${response.status}. ${text.slice(0, 200)}`.trim();
      } else {
        ok = true;
      }
    } catch {
      error = 'Could not reach Discord. Check the webhook URL and try again.';
    }
  }

  await query(
    'INSERT INTO announcements (title, message, ok, error, created_at) VALUES ($1,$2,$3,$4,$5)',
    [title, message, ok, error, Date.now()],
  );
  if (!ok) throw new HttpError(502, error);
  res.json({ ok: true });
}));

// ---------- static files + errors ----------

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
app.use(express.static(PUBLIC_DIR, { index: 'index.html', maxAge: 0 }));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof multer.MulterError) {
    const map = {
      LIMIT_FILE_SIZE: 'A file is too large. The limit is 500 MB per file.',
      LIMIT_FILE_COUNT: `Too many files. The limit is ${MAX_AUDIO_FILES + 1} files.`,
      LIMIT_UNEXPECTED_FILE: 'Unexpected file field in the upload.',
    };
    return res.status(413).json({ error: map[err.code] || `Upload failed: ${err.message}` });
  }
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body.' });
  console.error(err);
  res.status(500).json({ error: 'Server error. Try again.' });
});

// ---------- start ----------

await initDb();
await ensureOwner();
await ensureExtraAccounts();

app.listen(PORT, HOST, () => {
  console.log(`ZXV Records is running at http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}`);
  console.log(`Database: ${hasDatabaseUrl ? 'Postgres via DATABASE_URL (Neon)' : 'local in-memory dev database (set DATABASE_URL for Neon)'}`);
  console.log(`Google login: ${GOOGLE_LOGIN_ENABLED ? 'on' : 'off (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET)'}`);
  console.log(`Discord bot: ${DISCORD_BOT_TOKEN ? 'token set' : 'off (set DISCORD_BOT_TOKEN)'}`);
});
