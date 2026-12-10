import {
  ensureSchema, json, fail, hashPassword, safeEqual, checkPasswordRules, sessionCookie, clearCookie, createSession,
  currentUser, endSession, trustedWrite, audit, cleanFeature, activeEvent, MAX_PHOTOS, FOTOS_LIMIT
} from '../_lib/core.js';

const body = async req => { try { return await req.json(); } catch { return {}; } };
const now = () => Math.floor(Date.now() / 1000);

export async function onRequest(ctx) {
  const { request: req, env, params } = ctx;
  if (!env.DB) return fail('La base de datos todavía no está conectada en Cloudflare (falta el enlace DB)', 503);
  try {
    await ensureSchema(env);
    if (!trustedWrite(req)) return fail('Petición no permitida', 403);
    const seg = (params.path || []);
    const path = seg.join('/');
    const M = req.method;
    const user = await currentUser(req, env);
    const needUser = () => user ? null : fail('Inicia sesión para editar', 401);
    const needAdmin = () => user && user.role === 'admin' ? null : fail('Solo el administrador puede hacer esto', 403);

    // ---------- públicas ----------
    if (M === 'GET' && path === 'state') {
      const evq = new URL(req.url).searchParams.get('event');
      if (!evq) await autoSeed(env, req);
      return getState(env, user, evq);
    }
    if (M === 'GET' && path === 'me') {
      const c = await env.DB.prepare('SELECT COUNT(*) n FROM users').first();
      return json({ user, setup: c.n === 0, maxPhotos: MAX_PHOTOS, photoStore: env.PHOTOS ? 'r2' : env.FOTOS ? 'd1' : null });
    }
    if (M === 'POST' && path === 'setup') return setup(req, env);
    if (M === 'POST' && path === 'login') return login(req, env);
    if (M === 'POST' && path === 'logout') { await endSession(req, env); return json({ ok: true }, 200, { 'set-cookie': clearCookie() }); }

    // ---------- editores ----------
    let e = needUser(); if (e) return e;

    if (M === 'POST' && path === 'me/password') {
      const b = await body(req);
      const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first();
      const h = await hashPassword(String(b.current || ''), u.salt);
      if (!safeEqual(h.hash, u.pass_hash)) return fail('La contraseña actual no es correcta');
      const r = checkPasswordRules(b.password); if (r) return fail(r);
      const n = await hashPassword(b.password);
      await env.DB.prepare('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?').bind(n.hash, n.salt, user.id).run();
      await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id).run();
      const tok = await createSession(env, user.id);
      await audit(env, user, 'cambió su contraseña');
      return json({ ok: true }, 200, { 'set-cookie': sessionCookie(tok, req) });
    }

    if (M === 'PUT' && path === 'event') {
      const b = await body(req); const ev = await activeEvent(env);
      const title = String(b.title || '').trim().slice(0, 120) || ev.title, subtitle = String(b.subtitle ?? ev.subtitle).slice(0, 160);
      await env.DB.prepare("UPDATE events SET title = ?, subtitle = ?, updated_at = datetime('now') WHERE id = ?").bind(title, subtitle, ev.id).run();
      await audit(env, user, 'editó el evento', `${ev.title} → ${title}`);
      return json({ ok: true });
    }
    if (M === 'POST' && path === 'event/close') {
      const b = await body(req); const ev = await activeEvent(env);
      if (b.mode === 'delete') {
        if ((e = needAdmin())) return e;
        await deleteEvent(env, ev.id);
        await audit(env, user, 'borró definitivamente el evento', ev.title);
      } else {
        await env.DB.prepare("UPDATE events SET status = 'archivado', closed_at = datetime('now') WHERE id = ?").bind(ev.id).run();
        await audit(env, user, 'archivó el evento', ev.title);
      }
      const t = String(b.next_title || '').trim().slice(0, 120) || 'Nuevo evento';
      await env.DB.prepare('INSERT INTO events (title, subtitle) VALUES (?, ?)').bind(t, String(b.next_subtitle || '').slice(0, 160)).run();
      await audit(env, user, 'abrió un evento nuevo', t);
      return json({ ok: true });
    }
    if (M === 'GET' && path === 'events') {
      const r = await env.DB.prepare('SELECT e.*, (SELECT COUNT(*) FROM features f WHERE f.event_id = e.id) n FROM events e ORDER BY e.id DESC LIMIT 200').all();
      return json({ events: r.results });
    }
    if (seg[0] === 'events' && seg[1] && seg[2] === 'reopen' && M === 'POST') {
      const id = +seg[1]; const ev = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(id).first(); if (!ev) return fail('No existe', 404);
      await env.DB.prepare("UPDATE events SET status = 'archivado', closed_at = datetime('now') WHERE status = 'activo'").run();
      await env.DB.prepare("UPDATE events SET status = 'activo', closed_at = NULL, updated_at = datetime('now') WHERE id = ?").bind(id).run();
      await audit(env, user, 'reabrió el evento', ev.title);
      return json({ ok: true });
    }
    if (seg[0] === 'events' && seg[1] && M === 'DELETE') {
      if ((e = needAdmin())) return e;
      const id = +seg[1]; const ev = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(id).first(); if (!ev) return fail('No existe', 404);
      if (ev.status === 'activo') return fail('Cierra el evento antes de borrarlo');
      await deleteEvent(env, id); await audit(env, user, 'borró definitivamente el evento', ev.title);
      return json({ ok: true });
    }

    if (M === 'POST' && path === 'features') {
      const b = await body(req); const { f, error } = cleanFeature(b); if (error) return fail(error);
      const ev = await activeEvent(env);
      const r = await env.DB.prepare('INSERT INTO features (event_id, kind, estado, tipo, titulo, descripcion, region, distrito, via, km, detenidos, t, t_tipo, lat, lon, geom, gps, corredor, updated_by, meta) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(ev.id, f.kind, f.estado, f.tipo, f.titulo, f.descripcion, f.region, f.distrito, f.via, f.km, f.detenidos, f.t, f.t_tipo, f.lat, f.lon, f.geom, f.gps, f.corredor, user.username, f.meta).run();
      await audit(env, user, `agregó ${f.kind}`, f.titulo);
      return json({ ok: true, id: r.meta.last_row_id });
    }
    if (M === 'POST' && path === 'import') {
      const b = await body(req);
      const r = await importPoints(env, user.username, b.puntos, b.title);
      await audit(env, user, 'cargó puntos del reporte', `${r.n} nuevos, ${r.skipped} ya estaban`);
      return json({ ok: true, ...r });
    }
    if (seg[0] === 'features' && seg[1] && !seg[2]) {
      const id = +seg[1]; const old = await env.DB.prepare('SELECT * FROM features WHERE id = ?').bind(id).first(); if (!old) return fail('No existe', 404);
      if (M === 'PUT') {
        const b = await body(req); const { f, error } = cleanFeature({ ...b, kind: old.kind }); if (error) return fail(error);
        await env.DB.prepare("UPDATE features SET estado=?, tipo=?, titulo=?, descripcion=?, region=?, distrito=?, via=?, km=?, detenidos=?, t=?, t_tipo=?, lat=?, lon=?, geom=?, gps=?, corredor=?, meta=?, updated_at=datetime('now'), updated_by=? WHERE id=?")
          .bind(f.estado, f.tipo, f.titulo, f.descripcion, f.region, f.distrito, f.via, f.km, f.detenidos, f.t, f.t_tipo, f.lat, f.lon, f.geom, f.gps, f.corredor, f.meta ?? old.meta, user.username, id).run();
        await audit(env, user, `editó ${old.kind}`, old.titulo === f.titulo ? f.titulo : `${old.titulo} → ${f.titulo}`);
        return json({ ok: true });
      }
      if (M === 'DELETE') {
        const ph = await env.DB.prepare('SELECT r2_key FROM photos WHERE feature_id = ?').bind(id).all();
        for (const p of ph.results) await removeBlob(env, p.r2_key);
        await env.DB.batch([env.DB.prepare('DELETE FROM photos WHERE feature_id = ?').bind(id), env.DB.prepare('DELETE FROM features WHERE id = ?').bind(id)]);
        await audit(env, user, `quitó ${old.kind}`, old.titulo);
        return json({ ok: true });
      }
    }
    if (seg[0] === 'features' && seg[1] && seg[2] === 'photos' && M === 'POST') {
      if (!env.PHOTOS && !env.FOTOS) return fail('El almacén de fotos no está configurado (falta el enlace FOTOS en Cloudflare)', 503);
      const id = +seg[1]; const ft = await env.DB.prepare('SELECT id, titulo FROM features WHERE id = ?').bind(id).first(); if (!ft) return fail('No existe', 404);
      const c = await env.DB.prepare('SELECT COUNT(*) n FROM photos WHERE feature_id = ?').bind(id).first();
      if (c.n >= MAX_PHOTOS) return fail(`Máximo ${MAX_PHOTOS} fotos por punto`);
      const fd = await req.formData(); const file = fd.get('file');
      if (!file || typeof file === 'string') return fail('Falta la foto');
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return fail('Formato no permitido');
      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      let key;
      if (env.PHOTOS) {
        if (file.size > 4 * 1024 * 1024) return fail('La foto pesa más de 4 MB');
        key = `f${id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
        await env.PHOTOS.put(key, file.stream(), { httpMetadata: { contentType: file.type } });
      } else {
        if (file.size > 1.8 * 1024 * 1024) return fail('La foto pesa más de 1,8 MB');
        const used = await env.FOTOS.prepare('SELECT COALESCE(SUM(size),0) s FROM blobs').first();
        if (used.s + file.size > FOTOS_LIMIT * 0.98) return fail('El almacén de fotos está lleno. Depura fotos antiguas en Evento → Espacio de fotos.');
        const buf = new Uint8Array(await file.arrayBuffer());
        const r = await env.FOTOS.prepare('INSERT INTO blobs (data, type, size) VALUES (?, ?, ?)').bind(buf, file.type, buf.byteLength).run();
        key = `d1/${r.meta.last_row_id}.${ext}`;
      }
      await env.DB.prepare('INSERT INTO photos (feature_id, r2_key, created_by) VALUES (?, ?, ?)').bind(id, key, user.username).run();
      await audit(env, user, 'subió una foto', ft.titulo);
      return json({ ok: true });
    }
    if (seg[0] === 'photos' && seg[1] && M === 'DELETE') {
      const p = await env.DB.prepare('SELECT p.*, f.titulo FROM photos p JOIN features f ON f.id = p.feature_id WHERE p.id = ?').bind(+seg[1]).first(); if (!p) return fail('No existe', 404);
      await removeBlob(env, p.r2_key);
      await env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(p.id).run();
      await audit(env, user, 'quitó una foto', p.titulo);
      return json({ ok: true });
    }

    if (M === 'GET' && path === 'storage') return json(await storage(env));
    if (M === 'POST' && path === 'storage/purge') {
      if ((e = needAdmin())) return e;
      const b = await body(req); let q, args = [];
      if (b.scope === 'archived') q = "SELECT p.id, p.r2_key FROM photos p JOIN features f ON f.id = p.feature_id JOIN events e ON e.id = f.event_id WHERE e.status = 'archivado'";
      else if (b.scope === 'older') { const d = Math.max(1, Math.min(3650, +b.days || 30)); q = "SELECT id, r2_key FROM photos WHERE created_at < datetime('now', ?)"; args = [`-${d} days`]; }
      else return fail('Elige qué depurar');
      const rows = (await env.DB.prepare(q).bind(...args).all()).results;
      for (const p of rows) { await removeBlob(env, p.r2_key); await env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(p.id).run(); }
      await audit(env, user, 'depuró fotos', `${rows.length} fotos (${b.scope === 'older' ? 'más de ' + b.days + ' días' : 'eventos archivados'})`);
      return json({ ok: true, n: rows.length, ...(await storage(env)) });
    }
    if (M === 'GET' && path === 'audit') {
      const r = await env.DB.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 150').all();
      return json({ items: r.results });
    }

    // ---------- administrador ----------
    if (path === 'users' || seg[0] === 'users') {
      if ((e = needAdmin())) return e;
      if (M === 'GET' && path === 'users') {
        const r = await env.DB.prepare('SELECT id, username, name, role, active, created_at FROM users ORDER BY id').all();
        return json({ users: r.results });
      }
      if (M === 'POST' && path === 'users') {
        const b = await body(req); const un = String(b.username || '').trim().toLowerCase();
        if (!/^[a-z0-9._-]{3,30}$/.test(un)) return fail('Usuario: 3 a 30 letras, números, punto o guion');
        const r = checkPasswordRules(b.password); if (r) return fail(r);
        const ex = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(un).first(); if (ex) return fail('Ese usuario ya existe');
        const h = await hashPassword(b.password);
        await env.DB.prepare('INSERT INTO users (username, name, pass_hash, salt, role) VALUES (?, ?, ?, ?, ?)').bind(un, String(b.name || '').slice(0, 80), h.hash, h.salt, b.role === 'admin' ? 'admin' : 'editor').run();
        await audit(env, user, 'creó el usuario', un);
        return json({ ok: true });
      }
      if (M === 'PUT' && seg[1]) {
        const id = +seg[1], b = await body(req);
        const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first(); if (!u) return fail('No existe', 404);
        if (id === user.id && (b.active === false || b.role === 'editor')) return fail('No puedes quitarte tu propio acceso de administrador');
        if (b.password) { const r = checkPasswordRules(b.password); if (r) return fail(r); const h = await hashPassword(b.password); await env.DB.prepare('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?').bind(h.hash, h.salt, id).run(); await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run(); }
        if (b.active !== undefined) { await env.DB.prepare('UPDATE users SET active = ? WHERE id = ?').bind(b.active ? 1 : 0, id).run(); if (!b.active) await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run(); }
        if (b.role) await env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(b.role === 'admin' ? 'admin' : 'editor', id).run();
        if (b.name !== undefined) await env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(String(b.name).slice(0, 80), id).run();
        await audit(env, user, 'modificó el usuario', `${u.username}${b.password ? ' (nueva contraseña)' : ''}${b.active === false ? ' (desactivado)' : b.active === true ? ' (activado)' : ''}`);
        return json({ ok: true });
      }
    }
    return fail('Ruta no encontrada', 404);
  } catch (err) {
    return json({ error: 'Error del servidor', detail: String(err && err.message || err).slice(0, 200) }, 500);
  }
}

async function importPoints(env, username, puntos, title) {
  const ev = await activeEvent(env); let n = 0, skipped = 0;
  const norm = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const have = new Set((await env.DB.prepare('SELECT titulo FROM features WHERE event_id = ?').bind(ev.id).all()).results.map(r => norm(r.titulo)));
  for (const p of (puntos || []).slice(0, 300)) {
    if (have.has(norm(p.titulo))) { skipped++; continue; }
    const { f } = cleanFeature({ ...p, kind: 'punto', km: p.km || '', detenidos: p.detenidos || '' }); if (!f) continue;
    await env.DB.prepare('INSERT INTO features (event_id, kind, estado, tipo, titulo, descripcion, region, distrito, via, km, detenidos, t, t_tipo, lat, lon, geom, gps, corredor, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(ev.id, f.kind, f.estado, f.tipo, f.titulo, f.descripcion, f.region, f.distrito, f.via, f.km, f.detenidos, f.t, f.t_tipo, f.lat, f.lon, null, f.gps, f.corredor, username).run();
    have.add(norm(p.titulo)); n++;
  }
  if (title && (!ev.title || ev.title === 'Nuevo evento')) await env.DB.prepare('UPDATE events SET title = ? WHERE id = ?').bind(String(title).slice(0, 120), ev.id).run();
  return { n, skipped };
}

// Carga sola los puntos de data/bloqueos.json una vez por cada versión del reporte
// (campo "actualizado"). Si luego limpias el mapa, no vuelven hasta que haya un reporte nuevo.
async function autoSeed(env, req) {
  try {
    if (!env.ASSETS) return;
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run();
    const r = await env.ASSETS.fetch(new URL('/data/bloqueos.json', req.url));
    if (!r.ok) return;
    const d = await r.json(); const ver = String(d.actualizado || '');
    if (!ver || !Array.isArray(d.puntos)) return;
    const row = await env.DB.prepare("SELECT v FROM kv WHERE k = 'reporte'").first();
    if (row && row.v === ver) return;
    await env.DB.prepare("INSERT INTO kv (k, v) VALUES ('reporte', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(ver).run();
    const { n, skipped } = await importPoints(env, 'reporte', d.puntos, d.tema);
    await audit(env, { username: 'sistema' }, 'cargó el reporte del día', `${n} nuevos, ${skipped} ya estaban (${ver})`);
  } catch (e) { /* si falla, el mapa sigue funcionando */ }
}

async function getState(env, user, evId) {
  let ev;
  if (evId && user) ev = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(+evId).first();
  if (!ev) ev = await activeEvent(env);
  const fs = await env.DB.prepare('SELECT * FROM features WHERE event_id = ? ORDER BY id').bind(ev.id).all();
  const ph = await env.DB.prepare('SELECT p.id, p.feature_id, p.r2_key, p.created_at FROM photos p JOIN features f ON f.id = p.feature_id WHERE f.event_id = ? ORDER BY p.id').bind(ev.id).all();
  const photos = {};
  for (const p of ph.results) (photos[p.feature_id] ??= []).push({ id: p.id, url: '/photos/' + p.r2_key, at: p.created_at });
  const feats = fs.results.map(f => ({ ...f, id: String(f.id), geom: f.geom ? JSON.parse(f.geom) : null, meta: f.meta ? JSON.parse(f.meta) : null, gps: !!f.gps, corredor: !!f.corredor }));
  const last = feats.reduce((m, f) => f.updated_at > m ? f.updated_at : m, ev.updated_at);
  return json({ event: ev, features: feats, photos, updated_at: last });
}

async function removeBlob(env, key) {
  if (!key) return;
  const m = key.match(/^d1\/(\d+)\./);
  if (m) { if (env.FOTOS) await env.FOTOS.prepare('DELETE FROM blobs WHERE id = ?').bind(+m[1]).run(); }
  else if (env.PHOTOS) await env.PHOTOS.delete(key);
}

async function storage(env) {
  const n = (await env.DB.prepare('SELECT COUNT(*) n FROM photos').first()).n;
  if (env.PHOTOS) return { store: 'r2', photos: n, used: null, limit: null, pct: null };
  if (!env.FOTOS) return { store: null, photos: n, used: 0, limit: FOTOS_LIMIT, pct: 0 };
  const u = (await env.FOTOS.prepare('SELECT COALESCE(SUM(size),0) s FROM blobs').first()).s;
  return { store: 'd1', photos: n, used: u, limit: FOTOS_LIMIT, pct: Math.round(u / FOTOS_LIMIT * 1000) / 10 };
}

async function deleteEvent(env, id) {
  const ph = await env.DB.prepare('SELECT p.r2_key FROM photos p JOIN features f ON f.id = p.feature_id WHERE f.event_id = ?').bind(id).all();
  for (const p of ph.results) await removeBlob(env, p.r2_key);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM photos WHERE feature_id IN (SELECT id FROM features WHERE event_id = ?)').bind(id),
    env.DB.prepare('DELETE FROM features WHERE event_id = ?').bind(id),
    env.DB.prepare('DELETE FROM events WHERE id = ?').bind(id)
  ]);
}

async function setup(req, env) {
  const c = await env.DB.prepare('SELECT COUNT(*) n FROM users').first();
  if (c.n > 0) return fail('El administrador ya fue creado', 403);
  const b = await body(req);
  if (!env.SETUP_KEY || !safeEqual(String(b.key || ''), String(env.SETUP_KEY))) return fail('Clave de instalación incorrecta', 403);
  const un = String(b.username || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(un)) return fail('Usuario: 3 a 30 letras, números, punto o guion');
  const r = checkPasswordRules(b.password); if (r) return fail(r);
  const h = await hashPassword(b.password);
  await env.DB.prepare("INSERT INTO users (username, name, pass_hash, salt, role) VALUES (?, ?, ?, ?, 'admin')").bind(un, String(b.name || '').slice(0, 80), h.hash, h.salt).run();
  const u = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(un).first();
  const tok = await createSession(env, u.id);
  await audit(env, { username: un }, 'creó la cuenta de administrador');
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(tok, req) });
}

async function login(req, env) {
  const b = await body(req); const un = String(b.username || '').trim().toLowerCase();
  const ip = req.headers.get('cf-connecting-ip') || 'x';
  const keys = [`u:${un}`, `ip:${ip}`];
  for (const k of keys) {
    const a = await env.DB.prepare('SELECT * FROM login_attempts WHERE k = ?').bind(k).first();
    if (a && a.until > now()) return fail(`Demasiados intentos. Espera ${Math.ceil((a.until - now()) / 60)} min`, 429);
  }
  const u = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(un).first();
  const h = await hashPassword(String(b.password || ''), u ? u.salt : 'x'.repeat(32));
  if (!u || !u.active || !safeEqual(h.hash, u.pass_hash)) {
    for (const k of keys) {
      const a = await env.DB.prepare('SELECT * FROM login_attempts WHERE k = ?').bind(k).first();
      const fails = (a && a.until <= now() && a.fails >= 5 ? 0 : (a ? a.fails : 0)) + 1;
      const until = fails >= 5 ? now() + 15 * 60 : 0;
      await env.DB.prepare('INSERT INTO login_attempts (k, fails, until) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET fails = excluded.fails, until = excluded.until').bind(k, fails, until).run();
    }
    return fail('Usuario o contraseña incorrectos', 401);
  }
  await env.DB.prepare('DELETE FROM login_attempts WHERE k IN (?, ?)').bind(...keys).run();
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now()).run();
  const tok = await createSession(env, u.id);
  await audit(env, u, 'inició sesión');
  return json({ ok: true, user: { id: u.id, username: u.username, name: u.name, role: u.role } }, 200, { 'set-cookie': sessionCookie(tok, req) });
}
