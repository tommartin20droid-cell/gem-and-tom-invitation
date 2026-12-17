const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { createAdminSite } = require('./admin-site');
const { createEmailService } = require('./email-service');

const PORT = Number(process.env.PORT || 3000);
const BIND_HOST = process.env.BIND_HOST || '127.0.0.1';
const SERVE_STATIC = process.env.SERVE_STATIC !== 'false';
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'rsvps.sqlite');
const LEGACY_JSON_FILE = path.join(DATA_DIR, 'rsvps.json');
const ADMIN_API_TOKEN = process.env.ADMIN_API_TOKEN || '';
const TURNSTILE_SECRET_KEY = process.env.TURNSTILE_SECRET_KEY ||
  (process.env.NODE_ENV === 'production' ? '' : '1x0000000000000000000000000000000AA');
const TURNSTILE_HOSTNAME = process.env.TURNSTILE_HOSTNAME || '';
const MIN_FORM_TIME_MS = 3000;
const TRUST_PROXY = process.env.TRUST_PROXY === 'true';
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || 20);
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_BODY_BYTES = 32 * 1024;
const ALLOWED_ORIGINS = new Set(
  (process.env.PUBLIC_SITE_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',').map(value => value.trim()).filter(Boolean)
);
const rateLimits = new Map();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
db.exec(`
  CREATE TABLE IF NOT EXISTS rsvps (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    guest_name TEXT NOT NULL,
    attending INTEGER NOT NULL CHECK (attending IN (0, 1)),
    party_size INTEGER NOT NULL CHECK (party_size >= 0 AND party_size <= 6),
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    additional_guests TEXT NOT NULL DEFAULT '',
    dietary TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS rsvps_created_at_idx ON rsvps (created_at);
`);

const insertRsvp = db.prepare(`
  INSERT INTO rsvps (
    id, created_at, guest_name, attending, party_size,
    email, phone, additional_guests, dietary, message
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

function saveRsvp(rsvp) {
  insertRsvp.run(
    rsvp.id, rsvp.createdAt, rsvp.guestName, rsvp.attending ? 1 : 0,
    rsvp.partySize, rsvp.email, rsvp.phone, rsvp.additionalGuests,
    rsvp.dietary, rsvp.message
  );
}

function migrateLegacyJson() {
  if (!fs.existsSync(LEGACY_JSON_FILE)) return;
  const count = db.prepare('SELECT COUNT(*) AS count FROM rsvps').get().count;
  if (count > 0) return;
  const responses = JSON.parse(fs.readFileSync(LEGACY_JSON_FILE, 'utf8'));
  if (!Array.isArray(responses)) return;
  db.exec('BEGIN');
  try {
    responses.forEach(saveRsvp);
    db.exec('COMMIT');
    fs.renameSync(LEGACY_JSON_FILE, `${LEGACY_JSON_FILE}.migrated`);
    console.log(`Migrated ${responses.length} RSVP(s) from JSON to SQLite.`);
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
migrateLegacyJson();

function mapRsvp(row) {
  return {
    id: row.id,
    createdAt: row.created_at,
    guestName: row.guest_name,
    attending: Boolean(row.attending),
    partySize: row.party_size,
    email: row.email,
    phone: row.phone,
    additionalGuests: row.additional_guests,
    dietary: row.dietary,
    message: row.message
  };
}

function allRsvps() {
  return db.prepare('SELECT * FROM rsvps ORDER BY created_at ASC').all().map(mapRsvp);
}

function setCors(req, res) {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (!ALLOWED_ORIGINS.has(origin)) return false;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  return true;
}

function sendJson(req, res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'none'"
  });
  res.end(JSON.stringify(payload));
}

function cleanString(value, maxLength) {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLength)
    : '';
}

function validateRsvp(input) {
  const guestName = cleanString(input.guestName, 120);
  const attending = input.attending === true || input.attending === 'yes';
  const partySize = attending ? Number(input.partySize) : 0;
  const email = cleanString(input.email, 180);

  if (guestName.length < 2) return { error: 'Please enter your full name.' };
  if (![true, false, 'yes', 'no'].includes(input.attending)) {
    return { error: 'Please tell us whether you can attend.' };
  }
  if (attending && (!Number.isInteger(partySize) || partySize < 1 || partySize > 6)) {
    return { error: 'Please choose a party size between 1 and 6.' };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'Please enter a valid email address or leave it blank.' };
  }

  return {
    value: {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      guestName,
      attending,
      partySize,
      email,
      phone: cleanString(input.phone, 60),
      additionalGuests: cleanString(input.additionalGuests, 500),
      dietary: cleanString(input.dietary, 1000),
      message: cleanString(input.message, 1000)
    }
  };
}

async function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => {
      body += chunk;
      if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
        reject(new Error('Request too large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function clientIp(req) {
  if (TRUST_PROXY && req.headers['x-forwarded-for']) {
    return req.headers['x-forwarded-for'].split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

const adminSite = createAdminSite({
  username: process.env.ADMIN_USERNAME || 'admin',
  passwordHash: process.env.ADMIN_PASSWORD_HASH || '',
  clientIp,
  emailService: createEmailService()
});

function withinRateLimit(req) {
  const now = Date.now();
  const ip = clientIp(req);
  const recent = (rateLimits.get(ip) || []).filter(timestamp => now - timestamp < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    rateLimits.set(ip, recent);
    return false;
  }
  recent.push(now);
  rateLimits.set(ip, recent);
  if (rateLimits.size > 1000) {
    for (const [key, timestamps] of rateLimits) {
      if (!timestamps.some(timestamp => now - timestamp < RATE_LIMIT_WINDOW_MS)) rateLimits.delete(key);
    }
  }
  return true;
}

function isAdmin(req) {
  if (!ADMIN_API_TOKEN) return false;
  const supplied = req.headers.authorization || '';
  const expected = `Bearer ${ADMIN_API_TOKEN}`;
  if (supplied.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

async function verifyTurnstile(req, token) {
  if (!TURNSTILE_SECRET_KEY || !token) return false;
  const parameters = new URLSearchParams({
    secret: TURNSTILE_SECRET_KEY,
    response: token
  });
  if (TRUST_PROXY) parameters.set('remoteip', clientIp(req));
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: parameters,
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) return false;
  const result = await response.json();
  if (!result.success) return false;
  if (TURNSTILE_HOSTNAME && result.hostname !== TURNSTILE_HOSTNAME) return false;
  return true;
}

async function handleRsvp(req, res) {
  if (!withinRateLimit(req)) {
    res.setHeader('Retry-After', Math.ceil(RATE_LIMIT_WINDOW_MS / 1000));
    return sendJson(req, res, 429, { ok: false, error: 'Too many attempts. Please try again later.' });
  }
  try {
    const raw = await readRequestBody(req);
    let input;
    try {
      input = JSON.parse(raw);
    } catch {
      return sendJson(req, res, 400, { ok: false, error: 'The response could not be read. Please try again.' });
    }
    if (cleanString(input.website, 200)) {
      return sendJson(req, res, 201, { ok: true, attending: true, partySize: 1 });
    }
    const startedAt = Number(input.formStartedAt);
    if (!Number.isFinite(startedAt) || startedAt > Date.now() || Date.now() - startedAt < MIN_FORM_TIME_MS) {
      return sendJson(req, res, 400, { ok: false, error: 'Please wait a moment before sending your response.' });
    }
    if (!TURNSTILE_SECRET_KEY) {
      return sendJson(req, res, 503, { ok: false, error: 'RSVP protection is not configured. Please contact the hosts.' });
    }
    const turnstileValid = await verifyTurnstile(req, cleanString(input.turnstileToken, 4096));
    if (!turnstileValid) {
      return sendJson(req, res, 403, { ok: false, error: 'The anti-spam check failed. Please refresh and try again.' });
    }
    const result = validateRsvp(input);
    if (result.error) return sendJson(req, res, 400, { ok: false, error: result.error });
    saveRsvp(result.value);
    return sendJson(req, res, 201, {
      ok: true,
      attending: result.value.attending,
      partySize: result.value.partySize
    });
  } catch (error) {
    console.error('RSVP error:', error.message);
    if (!res.headersSent) {
      return sendJson(req, res, 500, { ok: false, error: 'We could not save your response. Please try again.' });
    }
  }
}

function handleAdminList(req, res) {
  if (!isAdmin(req) && !adminSite.hasSession(req)) return sendJson(req, res, 401, { ok: false, error: 'Unauthorised' });
  const responses = allRsvps();
  const attending = responses.filter(response => response.attending);
  return sendJson(req, res, 200, {
    ok: true,
    summary: {
      responses: responses.length,
      attendingResponses: attending.length,
      declinedResponses: responses.length - attending.length,
      totalAttendees: attending.reduce((total, response) => total + response.partySize, 0)
    },
    responses
  });
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function handleAdminCsv(req, res) {
  if (!isAdmin(req) && !adminSite.hasSession(req)) return sendJson(req, res, 401, { ok: false, error: 'Unauthorised' });
  const fields = ['id', 'createdAt', 'guestName', 'attending', 'partySize', 'email', 'phone', 'additionalGuests', 'dietary', 'message'];
  const rows = allRsvps().map(response => fields.map(field => csvCell(response[field])).join(','));
  res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="gem-and-tom-rsvps.csv"',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(`${fields.map(csvCell).join(',')}\n${rows.join('\n')}\n`);
}

async function serveStatic(req, res, pathname) {
  let relativePath = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  if (!path.extname(relativePath)) relativePath = path.join(relativePath, 'index.html');
  const filePath = path.resolve(PUBLIC_DIR, relativePath);
  if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) throw Object.assign(new Error('Not found'), { code: 'ENOENT' });
    const content = await fsp.readFile(filePath);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Content-Length': content.length,
      'Cache-Control': ['.html', '.css', '.js'].includes(path.extname(filePath)) ? 'no-cache' : 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' https://*.trycloudflare.com https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com https://www.google.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()'
    });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Static file error:', error.message);
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Page not found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const isPublicRsvp = url.pathname === '/api/rsvp';
  if (isPublicRsvp && !setCors(req, res)) {
    return sendJson(req, res, 403, { ok: false, error: 'Origin not allowed' });
  }
  if (isPublicRsvp && req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '600',
      'Content-Length': '0'
    });
    return res.end();
  }
  if (adminSite.handle(req, res, url, allRsvps)) return;
  if (url.pathname === '/health') {
    db.prepare('SELECT 1').get();
    return sendJson(req, res, 200, { ok: true, database: 'sqlite' });
  }
  if (isPublicRsvp) {
    if (req.method !== 'POST') return sendJson(req, res, 405, { ok: false, error: 'Method not allowed' });
    return handleRsvp(req, res);
  }
  if (url.pathname === '/api/admin/rsvps') {
    if (req.method !== 'GET') return sendJson(req, res, 405, { ok: false, error: 'Method not allowed' });
    return handleAdminList(req, res);
  }
  if (url.pathname === '/api/admin/rsvps.csv') {
    if (req.method !== 'GET') return sendJson(req, res, 405, { ok: false, error: 'Method not allowed' });
    return handleAdminCsv(req, res);
  }
  if (!SERVE_STATIC) return sendJson(req, res, 404, { ok: false, error: 'Not found' });
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    return res.end('Method not allowed');
  }
  return serveStatic(req, res, url.pathname);
});

server.listen(PORT, BIND_HOST, () => {
  console.log(`Invitation server listening at http://${BIND_HOST}:${PORT}`);
  console.log(`SQLite database: ${DB_PATH}`);
  console.log(`Static website: ${SERVE_STATIC ? 'enabled' : 'disabled'}`);
  console.log(`Admin API: ${ADMIN_API_TOKEN ? 'configured' : 'not configured'}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
