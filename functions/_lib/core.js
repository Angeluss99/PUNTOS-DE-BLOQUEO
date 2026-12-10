// Utilidades del servidor (Cloudflare Pages Functions)
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL DEFAULT '', pass_hash TEXT NOT NULL, salt TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('admin','editor')), active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS login_attempts (k TEXT PRIMARY KEY, fails INTEGER NOT NULL DEFAULT 0, until INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, subtitle TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'activo', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), closed_at TEXT);
CREATE TABLE IF NOT EXISTS features (id INTEGER PRIMARY KEY AUTOINCREMENT, event_id INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'punto', estado TEXT NOT NULL DEFAULT 'interrumpido', tipo TEXT NOT NULL DEFAULT 'bloqueo', titulo TEXT NOT NULL DEFAULT '', descripcion TEXT NOT NULL DEFAULT '', region TEXT NOT NULL DEFAULT '', distrito TEXT NOT NULL DEFAULT '', via TEXT NOT NULL DEFAULT '', km TEXT NOT NULL DEFAULT '', detenidos TEXT NOT NULL DEFAULT '', t TEXT NOT NULL DEFAULT '', t_tipo TEXT NOT NULL DEFAULT 'Reporte', lat REAL, lon REAL, geom TEXT, gps INTEGER NOT NULL DEFAULT 0, corredor INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')), updated_by TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS features_event ON features(event_id);
CREATE TABLE IF NOT EXISTS photos (id INTEGER PRIMARY KEY AUTOINCREMENT, feature_id INTEGER NOT NULL, r2_key TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), created_by TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS photos_feature ON photos(feature_id);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL DEFAULT (datetime('now')), username TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '');`;

let schemaReady = false;
export async function ensureSchema(env) {
  if (schemaReady) return;
  await env.DB.batch(SCHEMA.trim().split(';\n').map(s => s.trim()).filter(Boolean).map(s => env.DB.prepare(s)));
  try { await env.DB.prepare('ALTER TABLE features ADD COLUMN meta TEXT').run(); } catch (e) { /* ya existe */ }
  if (env.FOTOS) await env.FOTOS.prepare("CREATE TABLE IF NOT EXISTS blobs (id INTEGER PRIMARY KEY AUTOINCREMENT, data BLOB NOT NULL, type TEXT NOT NULL DEFAULT 'image/jpeg', size INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')))").run();
  schemaReady = true;
}

export const MAX_PHOTOS = 5;
export const ESTADOS = ['interrumpido', 'restringido', 'latente', 'programado', 'normal'];
export const KINDS = ['punto', 'tramo', 'zona', 'alterna', 'texto'];
export const FOTOS_LIMIT = 500 * 1024 * 1024; // 500 MB por base D1 (plan gratuito)
export const TIPOS = ['bloqueo', 'concentracion', 'anuncio', 'huelga', 'policia', 'control', 'accidente', 'derrumbe', 'transbordo', 'campamento', 'salud', 'maquinaria', 'desvio', 'otro'];

export const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
export const fail = (msg, status = 400) => json({ error: msg }, status);

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const randomHex = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));
export const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

const ITER = 25000;
export async function hashPassword(pw, saltHex) {
  const salt = saltHex || randomHex(16);
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: ITER }, key, 256);
  return { hash: hex(bits), salt };
}
export function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
export function checkPasswordRules(pw) {
  if (typeof pw !== 'string' || pw.length < 10) return 'La contraseña debe tener al menos 10 caracteres';
  if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(pw) || !/\d/.test(pw)) return 'La contraseña debe combinar letras y números';
  return null;
}

const COOKIE = 'sid';
const TTL = 12 * 3600; // 12 horas
export function sessionCookie(token, req) {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${TTL}${secure}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
export async function createSession(env, userId) {
  const token = randomHex(32);
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), userId, Math.floor(Date.now() / 1000) + TTL).run();
  return token;
}
function readCookie(req) {
  const c = req.headers.get('cookie') || '';
  const m = c.match(/(?:^|;\s*)sid=([a-f0-9]{64})/);
  return m ? m[1] : null;
}
export async function currentUser(req, env) {
  const t = readCookie(req); if (!t) return null;
  const row = await env.DB.prepare('SELECT u.id, u.username, u.name, u.role, u.active, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').bind(await sha256(t)).first();
  if (!row || !row.active || row.expires_at < Date.now() / 1000) return null;
  return { id: row.id, username: row.username, name: row.name, role: row.role };
}
export async function endSession(req, env) {
  const t = readCookie(req); if (t) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(t)).run();
}

// Peticiones que cambian datos: deben venir de la misma página y con la cabecera de la app.
export function trustedWrite(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  const origin = req.headers.get('origin');
  const host = new URL(req.url).origin;
  if (origin && origin !== host) return false;
  return req.headers.get('x-app') === 'monitor';
}

export async function audit(env, user, action, detail = '') {
  await env.DB.prepare('INSERT INTO audit (username, action, detail) VALUES (?, ?, ?)').bind(user ? user.username : 'sistema', action, String(detail).slice(0, 500)).run();
}

const clip = (v, n) => String(v ?? '').slice(0, n);
export function cleanFeature(b) {
  const kind = KINDS.includes(b.kind) ? b.kind : 'punto';
  const f = {
    kind,
    estado: ESTADOS.includes(b.estado) ? b.estado : 'interrumpido',
    tipo: TIPOS.includes(b.tipo) ? b.tipo : 'bloqueo',
    titulo: clip(b.titulo, 140).trim() || 'Sin título',
    descripcion: clip(b.descripcion, 1500),
    region: clip(b.region, 60), distrito: clip(b.distrito, 120), via: clip(b.via, 140), km: clip(b.km, 30), detenidos: clip(b.detenidos, 120),
    t: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.t || '') ? b.t : '',
    t_tipo: clip(b.t_tipo || 'Reporte', 40),
    gps: b.gps ? 1 : 0, corredor: b.corredor ? 1 : 0,
    lat: null, lon: null, geom: null, meta: null
  };
  if (b.meta && typeof b.meta === 'object') { const m = JSON.stringify(b.meta); if (m.length < 4000) f.meta = m; }
  if (kind === 'punto' || kind === 'texto') {
    const lat = Number(b.lat), lon = Number(b.lon);
    if (!(lat > -19 && lat < 1 && lon > -82.5 && lon < -68)) return { error: 'Coordenadas fuera del Perú' };
    f.lat = lat; f.lon = lon;
  } else {
    const g = Array.isArray(b.geom) ? b.geom : null;
    if (!g || g.length < (kind === 'zona' ? 3 : 2) || g.length > 6000) return { error: 'La figura necesita más puntos' };
    const pts = g.map(p => [Number(p[0]), Number(p[1])]);
    if (pts.some(([a, o]) => !(a > -19 && a < 1 && o > -82.5 && o < -68))) return { error: 'La figura sale del Perú' };
    f.geom = JSON.stringify(pts.map(([a, o]) => [Math.round(a * 1e6) / 1e6, Math.round(o * 1e6) / 1e6]));
    const c = pts.reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]);
    f.lat = c[0] / pts.length; f.lon = c[1] / pts.length;
  }
  return { f };
}

export async function activeEvent(env) {
  let ev = await env.DB.prepare("SELECT * FROM events WHERE status = 'activo' ORDER BY id DESC LIMIT 1").first();
  if (!ev) {
    await env.DB.prepare("INSERT INTO events (title, subtitle) VALUES ('Nuevo evento', '')").run();
    ev = await env.DB.prepare("SELECT * FROM events WHERE status = 'activo' ORDER BY id DESC LIMIT 1").first();
  }
  return ev;
}
