// Modo editor: inicio de sesión, barra de edición, formularios, dibujo, eventos, usuarios e historial.
import { S, emit, on, canEdit } from './state.js';
import { api } from './api.js';
import { ESTADOS, ORDER, TIPOS, KINDS, REGIONES, svg, esc, toast, nowLocal, norm, fmtT, distKm, fmtKm, fmtMin, simplify } from './util.js';
import { map, REF } from './map.js';
import { Photos } from './photos.js';
import { openPoint, routeLabels } from './markers.js';

const $ = id => document.getElementById(id);
let reload;
const T_TIPOS = ['Reporte', 'Alerta SUTRAN', 'Foto de campo', 'Reporte de campo', 'Reporte de prensa', 'Inicio del bloqueo', 'Convocatoria'];

export function initEditor(o) {
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-import]'); if (b && canEdit()) { b.disabled = true; doImport().finally(() => { b.disabled = false; }); } });
  reload = async () => { await o.reload(); renderChrome(); };
  Photos.reload = reload;
  renderChrome();
  on('data', renderChrome);
  on('moved', onMoved);
  wireBar(); wirePopupActions(); wireDraw();
  $('stoWarn').querySelector('button').addEventListener('click', openStorage);
  Photos.after = () => checkStorage(true);
  if (S.mode === 'server' && S.setup) setTimeout(openSetup, 400);
}

/* ---------------- interfaz general ---------------- */
function renderChrome() {
  const b = $('bUser');
  if (S.mode !== 'server') { b.hidden = true; $('bAcc').hidden = true; $('edBar').hidden = true; return; }
  b.hidden = false;
  b.innerHTML = S.user ? `<span class="av">${esc((S.user.name || S.user.username).slice(0, 1).toUpperCase())}</span><span class="un">${esc(S.user.name || S.user.username)}</span>` : `${svg('user')}<span class="un">Ingresar</span>`;
  b.classList.toggle('in', !!S.user);
  $('bAcc').hidden = false; $('bAcc').classList.toggle('on', !!S.user);
  $('edBar').hidden = !canEdit();
  document.querySelectorAll('[data-admin]').forEach(x => x.hidden = !(S.user && S.user.role === 'admin'));
  $('app').classList.toggle('editing', canEdit());
  if (canEdit()) checkStorage(); else $('stoWarn').hidden = true;
}

function wireBar() {
  $('bUser').addEventListener('click', e => {
    if (!S.user) return S.setup ? openSetup() : openLogin();
    const m = $('userMenu'); m.hidden = !m.hidden; e.stopPropagation();
  });
  document.addEventListener('click', e => { if (!e.target.closest('#userMenu')) $('userMenu').hidden = true; if (!e.target.closest('.ed-ev')) { $('evMenu').hidden = true; document.querySelectorAll('.ddm').forEach(x => x.hidden = true); } });
  $('bAcc').addEventListener('click', () => {
    if (!S.user) return S.setup ? openSetup() : openLogin();
    const { el, close } = modal(S.user.name || S.user.username, `<div class="frm"><p class="fhint">@${esc(S.user.username)} · ${S.user.role === 'admin' ? 'Administrador' : 'Editor'}</p><button type="button" class="btn ghost" data-p>Cambiar mi contraseña</button><button type="button" class="btn danger" data-o>Cerrar sesión</button></div>`);
    el.querySelector('[data-p]').onclick = () => { close(); openPassword(); };
    el.querySelector('[data-o]').onclick = () => { close(); $('umOut').click(); };
  });
  $('umPass').addEventListener('click', openPassword);
  $('umOut').addEventListener('click', async () => { try { await api('logout', { method: 'POST' }); } catch {} S.user = null; S.viewing = null; await reload(); emit('editmode'); toast('Sesión cerrada'); });
  $('edBar').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act;
    if (MODES[a]) startMode(a);
    if (a === 'ev' || a === 'dd-ruta' || a === 'dd-area') {
      const id = a === 'ev' ? 'evMenu' : a === 'dd-ruta' ? 'ddRuta' : 'ddArea';
      const was = $(id).hidden; document.querySelectorAll('.ddm,#evMenu').forEach(x => x.hidden = true); $(id).hidden = !was; e.stopPropagation();
    }
    if (a === 'hist') openHistory();
    if (a === 'limpiar') openCloseEvent();
    if (a === 'users') openUsers();
  });
  $('evMenu').addEventListener('click', e => {
    const b = e.target.closest('[data-ev]'); if (!b) return; $('evMenu').hidden = true;
    ({ title: openEventTitle, close: openCloseEvent, list: openEvents, import: doImport, storage: openStorage })[b.dataset.ev]();
  });
}

/* ---------------- ventanas modales ---------------- */
function modal(title, html, { wide = false, auth = false } = {}) {
  const root = $('modal');
  root.classList.toggle('auth', auth);
  root.innerHTML = auth ? `<div class="mdl-c authc" role="dialog" aria-modal="true" aria-label="${esc(title)}"><button type="button" class="mdl-x" aria-label="Cerrar">×</button><div class="au-h"><img src="assets/logo.svg" alt="" width="52" height="52"><h2>${esc(title)}</h2><p>Monitor de eventos viales · Perú</p></div><div class="mdl-b">${html}</div></div>` : `<div class="mdl-c ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><button type="button" class="mdl-x" aria-label="Cerrar">×</button></header><div class="mdl-b">${html}</div></div>`;
  root.hidden = false;
  const close = () => { root.hidden = true; root.innerHTML = ''; root.classList.remove('auth'); };
  root.querySelector('.mdl-x').onclick = close;
  root.onclick = e => { if (e.target === root) close(); };
  const esc_ = e => { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc_); } };
  document.addEventListener('keydown', esc_);
  setTimeout(() => root.querySelector('input:not([type=hidden]),select,textarea,button.pri')?.focus(), 30);
  return { el: root.querySelector('.mdl-c'), close };
}
const errBox = (el, msg) => { const e = el.querySelector('.ferr'); e.textContent = msg || ''; e.hidden = !msg; };
async function submitting(btn, fn) { btn.disabled = true; const t = btn.textContent; btn.textContent = 'Guardando…'; try { await fn(); } finally { btn.disabled = false; btn.textContent = t; } }

function openLogin() {
  const { el, close } = modal('Acceso de editores', `
    <form class="frm au" autocomplete="on">
      <label class="fl"><span>Usuario</span><span class="iw">${svg('user')}<input name="username" required autocomplete="username" autocapitalize="none" spellcheck="false"></span></label>
      <label class="fl"><span>Contraseña</span><span class="iw">${svg('lock')}<input name="password" type="password" required autocomplete="current-password"><button type="button" class="eye" aria-label="Mostrar contraseña">${svg('eye')}</button></span></label>
      <p class="caps" hidden>Bloq Mayús está activado</p>
      <p class="ferr" hidden></p>
      <button class="btn go" type="submit">Ingresar</button>
      <p class="fhint">Solo usuarios autorizados por el administrador. Sin ingresar, el mapa se ve pero no se puede cambiar.</p>
    </form>`, { auth: true });
  const f = el.querySelector('form'); authFx(f);
  f.onsubmit = async e => {
    e.preventDefault(); errBox(el);
    await submitting(f.querySelector('button'), async () => {
      try { const d = await api('login', { method: 'POST', body: { username: f.username.value, password: f.password.value } }); S.user = d.user; close(); await reload(); emit('editmode'); toast(`Hola, ${d.user.name || d.user.username}`); }
      catch (err) { errBox(el, err.message); }
    });
  };
}

function openSetup() {
  const { el, close } = modal('Crear administrador', `
    <form class="frm au">
      <p class="fhint">Primera vez: crea tu cuenta. Necesitas la <b>clave de instalación</b> (SETUP_KEY) que pusiste en Cloudflare.</p>
      <label>Clave de instalación<input name="key" type="password" required autocomplete="off"></label>
      <label>Usuario<input name="username" required autocapitalize="none" placeholder="por ejemplo: jmontes"></label>
      <label>Nombre<input name="name" placeholder="Nombre que verán en el historial"></label>
      <label>Contraseña<input name="password" type="password" required autocomplete="new-password" minlength="10"></label>
      <label>Repite la contraseña<input name="password2" type="password" required autocomplete="new-password"></label>
      <p class="ferr" hidden></p>
      <button class="btn go" type="submit">Crear administrador</button>
    </form>`, { auth: true });
  const f = el.querySelector('form'); authFx(f);
  f.onsubmit = async e => {
    e.preventDefault(); errBox(el);
    if (f.password.value !== f.password2.value) return errBox(el, 'Las contraseñas no coinciden');
    await submitting(f.querySelector('button'), async () => {
      try { await api('setup', { method: 'POST', body: { key: f.key.value, username: f.username.value, name: f.name.value, password: f.password.value } }); const me = await api('me'); S.user = me.user; S.setup = false; close(); await reload(); emit('editmode'); toast('Cuenta de administrador creada'); }
      catch (err) { errBox(el, err.message); }
    });
  };
}

function openPassword() {
  $('userMenu').hidden = true;
  const { el, close } = modal('Cambiar mi contraseña', `
    <form class="frm">
      <label>Contraseña actual<input name="current" type="password" required autocomplete="current-password"></label>
      <label>Nueva contraseña<input name="password" type="password" required autocomplete="new-password" minlength="10"></label>
      <label>Repite la nueva<input name="password2" type="password" required autocomplete="new-password"></label>
      <p class="fhint">Mínimo 10 caracteres, con letras y números.</p>
      <p class="ferr" hidden></p>
      <button class="btn pri" type="submit">Guardar</button>
    </form>`);
  const f = el.querySelector('form');
  f.onsubmit = async e => {
    e.preventDefault(); errBox(el);
    if (f.password.value !== f.password2.value) return errBox(el, 'Las contraseñas no coinciden');
    await submitting(f.querySelector('button'), async () => {
      try { await api('me/password', { method: 'POST', body: { current: f.current.value, password: f.password.value } }); close(); toast('Contraseña actualizada'); }
      catch (err) { errBox(el, err.message); }
    });
  };
}

function authFx(f) {
  f.querySelectorAll('.eye').forEach(b => b.addEventListener('click', () => { const i = b.parentElement.querySelector('input'); const sh = i.type === 'password'; i.type = sh ? 'text' : 'password'; b.classList.toggle('on', sh); b.setAttribute('aria-label', sh ? 'Ocultar contraseña' : 'Mostrar contraseña'); }));
  const caps = f.querySelector('.caps');
  f.addEventListener('keyup', e => { if (caps && e.getModifierState) caps.hidden = !e.getModifierState('CapsLock'); });
}

/* ---------------- ubicar distrito y región automáticamente ---------------- */
function inRing(pt, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (((yi > pt[1]) !== (yj > pt[1])) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; }
function inGeom(pt, g) { const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []; return polys.some(p => inRing(pt, p[0]) && !p.slice(1).some(h => inRing(pt, h))); }
export function locate(lat, lon) {
  const pt = [lon, lat]; let region = '', distrito = '';
  const dep = (REF.deps?.features || []).find(f => inGeom(pt, f.geometry)); if (dep) region = REGIONES[norm(dep.properties.n)] || dep.properties.n;
  const dis = (REF.dists?.features || []).find(f => inGeom(pt, f.geometry));
  if (dis) {
    const n = dis.properties.n; const cap = S.caps.find(c => norm(c[4]) === norm(n) && norm(c[6]) === norm(region));
    distrito = cap ? `${cap[4]} · ${cap[5]}` : n;
  }
  return { region, distrito };
}
export function parseCoords(s) {
  const t = String(s).trim().toUpperCase().replace(/,/g, ' ').replace(/°/g, ' ');
  const m = t.match(/(-?\d+(?:\.\d+)?)\s*([NS])?\s+(-?\d+(?:\.\d+)?)\s*([EWO])?/);
  if (!m) return null;
  let a = +m[1], o = +m[3];
  if (m[2] === 'S') a = -Math.abs(a); if (m[2] === 'N') a = Math.abs(a);
  if (m[4] === 'W' || m[4] === 'O') o = -Math.abs(o); if (m[4] === 'E') o = Math.abs(o);
  if (!m[2] && !m[4] && a > 0 && o > 0 && a < 20 && o > 60) { a = -a; o = -o; } // Perú: si vienen sin signo
  if (!(a > -19 && a < 1 && o > -82.5 && o < -68)) return null;
  return { lat: a, lon: o };
}

/* ---------------- formulario de punto o figura ---------------- */
function openForm(f) {
  const isNew = !f.id, isPt = f.kind === 'punto' || f.kind === 'texto', isTx = f.kind === 'texto', isRt = f.kind === 'tramo' || f.kind === 'alterna';
  const opt = (obj, cur) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(typeof v === 'string' ? v : v.l)}</option>`).join('');
  const regs = Object.values(REGIONES);
  const { el, close } = modal(`${isNew ? 'Nuevo' : 'Editar'}: ${KINDS[f.kind]}`, `
    <form class="frm grid">
      <label class="w">${isTx ? 'Texto que se verá en el mapa' : 'Título'}<input name="titulo" required maxlength="${isTx ? 60 : 140}" value="${esc(f.titulo || '')}" placeholder="${isTx ? 'Ej.: Zona de transbordo MLB' : 'Ej.: Puente Sayhua, Mara'}"></label>
      ${isRt ? `<div class="w rtinfo">${svg('route')}<span><b>${fmtKm(f.meta?.dist_km ?? distKm(f.geom || []))}</b>${f.meta?.dur_min ? ` · ${fmtMin(f.meta.dur_min)} aprox.` : ''}${f.meta?.routed ? ' · sigue la carretera' : ' · línea libre'}</span></div>` : ''}
      <label>${isTx ? 'Color' : 'Estado'}<select name="estado">${opt(ESTADOS, f.estado || (isTx ? 'normal' : 'interrumpido'))}</select></label>
      ${f.kind === 'punto' ? `<label>Tipo de evento<select name="tipo">${opt(TIPOS, f.tipo || 'bloqueo')}</select></label>` : `<label>Tipo<input value="${esc(KINDS[f.kind])}" disabled></label>`}
      <div class="w more ${isTx ? 'tx' : ''}">
      <label class="w">Descripción<textarea name="descripcion" rows="3" maxlength="1500" placeholder="Qué pasa, cuántas personas, si hay treguas…">${esc(f.descripcion || '')}</textarea></label>
      <label>Región<select name="region"><option value="">—</option>${regs.map(r => `<option ${r === f.region ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
      <label>Distrito<input name="distrito" maxlength="120" value="${esc(f.distrito || '')}"></label>
      <label>Vía<input name="via" maxlength="140" value="${esc(f.via || '')}" placeholder="Ej.: Panamericana Sur (PE-1S)"></label>
      <label>Kilómetro<input name="km" maxlength="30" value="${esc(f.km || '')}"></label>
      <label>Fecha y hora<input name="t" type="datetime-local" value="${esc(f.t || nowLocal())}"></label>
      <label>Origen del dato<select name="t_tipo">${T_TIPOS.map(x => `<option ${x === (f.t_tipo || 'Reporte') ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label>Vehículos detenidos<input name="detenidos" maxlength="120" value="${esc(f.detenidos || '')}" placeholder="Ej.: 7 de pasajeros · 4 de carga"></label>
      ${isPt ? `<label>Coordenadas<span class="row"><input name="coords" value="${f.lat != null ? f.lat.toFixed(6) + ', ' + f.lon.toFixed(6) : ''}" placeholder="-14.0723, -72.0683 o 14.0723S 72.0683W"><button type="button" class="btn ghost sm" data-locate>Ubicar</button></span></label>` : ''}
      <div class="w chks">
        ${f.kind === 'punto' ? `<label class="ck2"><input type="checkbox" name="gps" ${f.gps ? 'checked' : ''}> Coordenada GPS de foto de campo</label>` : ''}
        <label class="ck2"><input type="checkbox" name="corredor" ${f.corredor ? 'checked' : ''}> Corredor minero</label>
      </div>
      </div>
      <p class="ferr w" hidden></p>
      <div class="w acts">${!isNew ? `<button type="button" class="btn danger" data-del="${esc(f.id)}">${svg('trash')}Quitar</button>` : ''}<span class="sp"></span><button type="button" class="btn ghost" data-cancel>Cancelar</button><button class="btn pri" type="submit">${isNew ? 'Publicar en el mapa' : 'Guardar cambios'}</button></div>
    </form>`, { wide: true });
  const fm = el.querySelector('form');
  fm.querySelector('[data-cancel]').onclick = () => { close(); clearTemp(); };
  const autoLoc = (lat, lon) => { const l = locate(lat, lon); if (l.region && !fm.region.value) fm.region.value = l.region; if (l.distrito && !fm.distrito.value) fm.distrito.value = l.distrito; };
  if (isNew && isPt && f.lat != null) autoLoc(f.lat, f.lon);
  if (isNew && !isPt && f.geom) autoLoc(f.geom[0][0], f.geom[0][1]);
  fm.querySelector('[data-locate]')?.addEventListener('click', () => {
    const c = parseCoords(fm.coords.value); if (!c) return errBox(el, 'No reconozco esas coordenadas o están fuera del Perú');
    errBox(el); fm.coords.value = `${c.lat.toFixed(6)}, ${c.lon.toFixed(6)}`; const l = locate(c.lat, c.lon); fm.region.value = l.region; fm.distrito.value = l.distrito; showTemp([c.lat, c.lon]);
  });
  fm.onsubmit = async e => {
    e.preventDefault(); errBox(el);
    const b = { kind: f.kind, meta: f.meta || null, titulo: fm.titulo.value, estado: fm.estado.value, tipo: fm.tipo ? fm.tipo.value : 'bloqueo', descripcion: fm.descripcion.value, region: fm.region.value, distrito: fm.distrito.value, via: fm.via.value, km: fm.km.value, t: fm.t.value, t_tipo: fm.t_tipo.value, detenidos: fm.detenidos.value, corredor: fm.corredor.checked, gps: fm.gps ? fm.gps.checked : false, geom: f.geom };
    if (isPt) { const c = parseCoords(fm.coords.value); if (!c) return errBox(el, 'Revisa las coordenadas'); b.lat = c.lat; b.lon = c.lon; }
    await submitting(fm.querySelector('button[type=submit]'), async () => {
      try {
        const r = isNew ? await api('features', { method: 'POST', body: b }) : await api(`features/${f.id}`, { method: 'PUT', body: b });
        close(); clearTemp(); await reload(); toast(isNew ? 'Publicado en el mapa' : 'Cambios guardados');
        const id = isNew ? String(r.id) : f.id; setTimeout(() => openPoint(id, 12), 200);
      } catch (err) { errBox(el, err.message); }
    });
  };
}

function confirmDelete(id) {
  const f = S.feats.find(x => x.id === id); if (!f) return;
  const n = Photos.count(id);
  const { el, close } = modal('Quitar del mapa', `<div class="frm"><p>Se quitará <b>${esc(f.titulo)}</b>${n ? ` y sus ${n} foto${n > 1 ? 's' : ''}` : ''}. Esta acción no se puede deshacer y quedará en el historial.</p><p class="ferr" hidden></p><div class="acts"><span class="sp"></span><button type="button" class="btn ghost" data-c>Cancelar</button><button type="button" class="btn danger" data-ok>Quitar</button></div></div>`);
  el.querySelector('[data-c]').onclick = close;
  el.querySelector('[data-ok]').onclick = async () => { try { await api(`features/${id}`, { method: 'DELETE' }); close(); map.closePopup(); await reload(); toast('Quitado del mapa'); } catch (err) { errBox(el, err.message); } };
}

function wirePopupActions() {
  document.addEventListener('click', e => {
    const ed = e.target.closest('[data-edit]'); if (ed && canEdit()) { const f = S.feats.find(x => x.id === ed.dataset.edit); if (f) { map.closePopup(); openForm({ ...f }); } return; }
    const dl = e.target.closest('[data-del]'); if (dl && canEdit()) { $('modal').hidden = true; confirmDelete(dl.dataset.del); }
  });
}

async function onMoved({ p, lat, lon }) {
  const l = locate(lat, lon);
  const { el, close } = modal('¿Mover el punto aquí?', `<div class="frm"><p><b>${esc(p.titulo)}</b> quedará en ${lat.toFixed(5)}, ${lon.toFixed(5)}${l.distrito ? ` (${esc(l.distrito)}, ${esc(l.region)})` : ''}.</p><p class="ferr" hidden></p><div class="acts"><span class="sp"></span><button type="button" class="btn ghost" data-c>Cancelar</button><button type="button" class="btn pri" data-ok>Guardar ubicación</button></div></div>`);
  el.querySelector('[data-c]').onclick = async () => { close(); await reload(); };
  el.querySelector('[data-ok]').onclick = async () => {
    try { await api(`features/${p.id}`, { method: 'PUT', body: { ...p, lat, lon, gps: false, region: l.region || p.region, distrito: l.distrito || p.distrito } }); close(); await reload(); toast('Ubicación actualizada'); }
    catch (err) { errBox(el, err.message); }
  };
}

/* ---------------- colocar puntos y dibujar ---------------- */
let draw = null, temp = null;
function showTemp(ll) { clearTemp(); temp = L.circleMarker(ll, { radius: 10, color: '#fff', weight: 3, fillColor: '#e5383b', fillOpacity: 1 }).addTo(map); map.setView(ll, Math.max(map.getZoom(), 12)); }
function clearTemp() { if (temp) { map.removeLayer(temp); temp = null; } }
function hint(html) { const h = $('drawBar'); h.innerHTML = html; h.hidden = !html; }
const MODES = {
  punto: { label: 'Punto', icon: 'pin', msg: 'Toca el mapa donde ocurre el evento' },
  texto: { label: 'Texto', icon: 'texto', msg: 'Toca el mapa donde quieres el texto' },
  tramo: { label: 'Tramo afectado', icon: 'route', routed: true, kind: 'tramo' },
  alterna: { label: 'Ruta alterna', icon: 'alterna', routed: true, kind: 'alterna' },
  linea: { label: 'Línea libre', icon: 'tramo', routed: false, kind: 'tramo' },
  zona: { label: 'Zona', icon: 'zona', kind: 'zona' },
  rect: { label: 'Rectángulo', icon: 'rect', kind: 'zona' },
  circle: { label: 'Círculo', icon: 'circle', kind: 'zona' }
};

function startMode(mode) {
  stopDraw(); $('evMenu').hidden = true; document.querySelectorAll('.ddm').forEach(x => x.hidden = true);
  const M = MODES[mode]; draw = { mode, pts: [], route: null, layer: L.layerGroup().addTo(map), routed: !!M.routed, seq: 0 };
  map.doubleClickZoom.disable();
  $('app').classList.add('picking');
  updDraw();
}
function routeColor() { return draw.mode === 'alterna' ? '#0891b2' : '#e5383b'; }
function circlePts(c, rM, n = 72) { const out = []; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; out.push([c[0] + (rM / 111320) * Math.sin(a), c[1] + (rM / (111320 * Math.cos(c[0] * Math.PI / 180))) * Math.cos(a)]); } return out; }
function rectPts(a, b) { return [[a[0], a[1]], [a[0], b[1]], [b[0], b[1]], [b[0], a[1]]]; }
function shapeNow() {
  const d = draw, p = d.pts;
  if (d.mode === 'rect') return p.length >= 2 ? rectPts(p[0], p[1]) : null;
  if (d.mode === 'circle') return p.length >= 2 ? circlePts(p[0], distKm([p[0], p[1]]) * 1000) : null;
  if (d.mode === 'zona') return p.length >= 3 ? p : null;
  return d.route ? d.route.geom : (p.length >= 2 ? p : null);
}
function updDraw(hover) {
  const d = draw; if (!d) return; const M = MODES[d.mode];
  d.layer.clearLayers();
  if (d.mode === 'punto' || d.mode === 'texto') { hint(`<span>${svg(M.icon)}${M.msg}</span>${d.mode === 'punto' ? '<button type="button" class="btn ghost sm" data-dr="coords">Escribir coordenadas</button>' : ''}<button type="button" class="btn ghost sm" data-dr="cancel">Cancelar</button>`); return; }
  const col = routeColor(), p = d.pts;
  let pts = p;
  if ((d.mode === 'rect' || d.mode === 'circle') && p.length === 1 && hover) pts = [p[0], hover];
  const shape = d.mode === 'rect' && pts.length >= 2 ? rectPts(pts[0], pts[1]) : d.mode === 'circle' && pts.length >= 2 ? circlePts(pts[0], distKm([pts[0], pts[1]]) * 1000) : null;
  if (shape) L.polygon(shape, { color: '#e5383b', weight: 2, fillOpacity: .15, dashArray: '6 6' }).addTo(d.layer);
  else if (d.mode === 'zona' && p.length > 2) L.polygon(p, { color: '#e5383b', weight: 2, fillOpacity: .15, dashArray: '6 6' }).addTo(d.layer);
  else if (MODES[d.mode].kind !== 'zona') {
    const g = d.route ? d.route.geom : p;
    if (g.length > 1) {
      L.polyline(g, { color: col, weight: 12, opacity: .2, lineCap: 'round' }).addTo(d.layer);
      L.polyline(g, { color: '#fff', weight: 7, opacity: .95, lineCap: 'round' }).addTo(d.layer);
      L.polyline(g, { color: col, weight: 4.5, dashArray: d.mode === 'alterna' ? '1 9' : null, lineCap: 'round' }).addTo(d.layer);
      routeLabels(g, col, d.route ? { dist_km: d.route.dist_km, dur_min: d.route.dur_min } : null).forEach(l => l.addTo(d.layer));
    }
  } else if (p.length > 1) L.polyline(p, { color: '#e5383b', weight: 2, dashArray: '6 6' }).addTo(d.layer);
  if (d.mode === 'circle' && pts.length >= 2) L.polyline([pts[0], pts[1]], { color: '#e5383b', weight: 1.5, dashArray: '4 4' }).addTo(d.layer);
  p.forEach((q, i) => L.circleMarker(q, { radius: i === 0 ? 7 : 5.5, color: '#fff', weight: 2.5, fillColor: MODES[d.mode].kind === 'zona' ? '#e5383b' : col, fillOpacity: 1 }).addTo(d.layer));
  const need = d.mode === 'zona' ? 3 : 2, ok = d.mode === 'rect' || d.mode === 'circle' ? p.length >= 2 : p.length >= need;
  const info = d.mode === 'circle' && pts.length >= 2 ? ` · radio ${fmtKm(distKm([pts[0], pts[1]]))}` : d.route ? ` · ${fmtKm(d.route.dist_km)}${d.route.dur_min ? ' · ' + fmtMin(d.route.dur_min) : ''}` : '';
  const help = d.mode === 'rect' ? 'toca dos esquinas opuestas' : d.mode === 'circle' ? 'toca el centro y luego el borde' : d.mode === 'zona' ? 'toca cada vértice del área' : p.length ? 'toca el siguiente punto de la ruta' : 'toca el punto de inicio';
  hint(`<span>${svg(M.icon)}<b>${esc(M.label)}</b>&nbsp;· ${help}${info}${d.busy ? ' · <em>calculando…</em>' : ''}</span>
    ${M.kind !== 'zona' && M.routed !== undefined ? `<label class="snap"><input type="checkbox" data-dr="snap" ${d.routed ? 'checked' : ''}> Seguir carretera</label>` : ''}
    <button type="button" class="btn ghost sm" data-dr="undo" ${p.length ? '' : 'disabled'}>Deshacer</button>
    <button type="button" class="btn ghost sm" data-dr="cancel">Cancelar</button>
    <button type="button" class="btn pri sm" data-dr="done" ${ok && !d.busy ? '' : 'disabled'}>Terminar</button>`);
}
async function reroute() {
  const d = draw; if (!d) return;
  if (!d.routed || d.pts.length < 2) { d.route = null; updDraw(); return; }
  const seq = ++d.seq; d.busy = true; updDraw();
  try {
    const coords = d.pts.map(p => `${p[1].toFixed(6)},${p[0].toFixed(6)}`).join(';');
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`).then(x => x.json());
    if (seq !== d.seq || draw !== d) return;
    if (r.code !== 'Ok' || !r.routes?.length) throw new Error('sin ruta');
    const rt = r.routes[0];
    d.route = { geom: rt.geometry.coordinates.map(c => [c[1], c[0]]), dist_km: rt.distance / 1000, dur_min: rt.duration / 60 };
  } catch (e) {
    if (seq !== d.seq || draw !== d) return;
    d.route = null; toast('No se encontró una carretera entre esos puntos; se dibuja en línea recta');
  }
  d.busy = false; updDraw();
}
function stopDraw() { if (draw?.layer) map.removeLayer(draw.layer); draw = null; hint(''); $('app').classList.remove('picking'); map.doubleClickZoom.enable(); }
function finishDraw() {
  const d = draw; if (!d) return; const M = MODES[d.mode];
  let geom = shapeNow(); if (!geom) return;
  const meta = {};
  if (d.mode === 'rect') meta.shape = 'rect';
  if (d.mode === 'circle') { meta.shape = 'circle'; meta.radius_m = Math.round(distKm([d.pts[0], d.pts[1]]) * 1000); meta.center = d.pts[0]; }
  if (M.kind !== 'zona') { meta.dist_km = Math.round((d.route ? d.route.dist_km : distKm(geom)) * 100) / 100; if (d.route) { meta.dur_min = Math.round(d.route.dur_min); meta.routed = true; } meta.waypoints = d.pts; }
  geom = simplify(geom.map(p => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6]), 1500);
  stopDraw();
  openForm({ kind: M.kind, geom, meta, estado: d.mode === 'alterna' ? 'normal' : 'interrumpido' });
}

function wireDraw() {
  map.on('click', e => {
    if (!draw) return;
    const ll = [e.latlng.lat, e.latlng.lng];
    if (draw.mode === 'punto' || draw.mode === 'texto') { const k = draw.mode; stopDraw(); showTemp(ll); openForm(k === 'texto' ? { kind: 'texto', lat: ll[0], lon: ll[1], estado: 'normal' } : { kind: 'punto', lat: ll[0], lon: ll[1] }); return; }
    if ((draw.mode === 'rect' || draw.mode === 'circle') && draw.pts.length >= 2) return;
    draw.pts.push(ll);
    if (draw.mode === 'rect' || draw.mode === 'circle') { updDraw(); if (draw.pts.length === 2) finishDraw(); return; }
    MODES[draw.mode].kind === 'zona' ? updDraw() : reroute();
  });
  map.on('mousemove', e => { if (draw && (draw.mode === 'rect' || draw.mode === 'circle') && draw.pts.length === 1) updDraw([e.latlng.lat, e.latlng.lng]); });
  map.on('dblclick', () => { if (draw && !draw.busy && shapeNow()) finishDraw(); });
  $('drawBar').addEventListener('click', e => {
    const b = e.target.closest('[data-dr]'); if (!b || b.tagName === 'INPUT') return;
    const a = b.dataset.dr;
    if (a === 'cancel') { stopDraw(); clearTemp(); }
    if (a === 'undo') { draw.pts.pop(); MODES[draw.mode].kind === 'zona' ? updDraw() : reroute(); }
    if (a === 'done') finishDraw();
    if (a === 'coords') { stopDraw(); openForm({ kind: 'punto' }); }
  });
  $('drawBar').addEventListener('change', e => { if (e.target.dataset.dr === 'snap' && draw) { draw.routed = e.target.checked; reroute(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && draw) stopDraw(); });
}

/* ---------------- evento: título, cierre, anteriores ---------------- */
function openEventTitle() {
  const { el, close } = modal('Datos del evento', `
    <form class="frm">
      <label>Título del evento<input name="title" required maxlength="120" value="${esc(S.event.title)}" placeholder="Ej.: Huelga en Challhuahuacho"></label>
      <label>Subtítulo<input name="subtitle" maxlength="160" value="${esc(S.event.subtitle || '')}" placeholder="Ej.: Corredor minero sur · Apurímac"></label>
      <p class="ferr" hidden></p><button class="btn pri" type="submit">Guardar</button>
    </form>`);
  const f = el.querySelector('form');
  f.onsubmit = async e => { e.preventDefault(); await submitting(f.querySelector('button'), async () => { try { await api('event', { method: 'PUT', body: { title: f.title.value, subtitle: f.subtitle.value } }); close(); await reload(); toast('Evento actualizado'); } catch (err) { errBox(el, err.message); } }); };
}

function openCloseEvent() {
  const admin = S.user?.role === 'admin', n = S.feats.length;
  const { el, close } = modal('Limpiar mapa', `
    <form class="frm">
      <p>«<b>${esc(S.event.title)}</b>» tiene ${n} elemento${n === 1 ? '' : 's'}. Elige qué hacer antes de dejar el mapa en blanco:</p>
      <label class="opt"><input type="radio" name="mode" value="archive" checked><span><b>Guardar en el historial y limpiar</b><small>El evento queda guardado con sus puntos y fotos en «Historial de eventos guardados». Se puede volver a abrir.</small></span></label>
      <label class="opt ${admin ? '' : 'dis'}"><input type="radio" name="mode" value="delete" ${admin ? '' : 'disabled'}><span><b>Eliminar sin guardar</b><small>${admin ? 'Se borran puntos, rutas, áreas y fotos. No se puede deshacer.' : 'Solo el administrador puede eliminar sin guardar.'}</small></span></label>
      <label>Nombre del siguiente evento (opcional)<input name="next" maxlength="120" placeholder="Nuevo evento"></label>
      <label class="ck2 conf" hidden><input type="checkbox" name="sure"> Entiendo que se elimina todo y no se puede recuperar</label>
      <p class="ferr" hidden></p>
      <div class="acts"><span class="sp"></span><button type="button" class="btn ghost" data-c>Cancelar</button><button class="btn pri" type="submit">Limpiar mapa</button></div>
    </form>`);
  const f = el.querySelector('form'), conf = el.querySelector('.conf'), go = f.querySelector('button[type=submit]');
  el.querySelector('[data-c]').onclick = close;
  f.addEventListener('change', () => { const del = f.mode.value === 'delete'; conf.hidden = !del; go.className = del ? 'btn danger' : 'btn pri'; go.textContent = del ? 'Eliminar y limpiar' : 'Guardar y limpiar'; });
  go.textContent = 'Guardar y limpiar';
  f.onsubmit = async e => {
    e.preventDefault(); errBox(el);
    if (f.mode.value === 'delete' && !f.sure.checked) return errBox(el, 'Marca la confirmación para eliminar');
    await submitting(go, async () => {
      try { await api('event/close', { method: 'POST', body: { mode: f.mode.value, next_title: f.next.value } }); close(); S.filters.region = null; S.filters.corredor = false; await reload(); toast(f.mode.value === 'delete' ? 'Evento eliminado. Mapa en blanco.' : 'Evento guardado en el historial. Mapa en blanco.'); }
      catch (err) { errBox(el, err.message); }
    });
  };
}

async function openEvents() {
  const { el, close } = modal('Historial de eventos guardados', '<div class="frm"><p class="fhint">Cargando…</p></div>', { wide: true });
  const render = async () => {
    try {
      const { events } = await api('events'); const admin = S.user?.role === 'admin';
      el.querySelector('.mdl-b').innerHTML = `<div class="tbl">${events.map(ev => `
        <div class="tr"><div class="td grow"><b>${esc(ev.title)}</b><small>${ev.status === 'activo' ? '<span class="pill ok">En el mapa ahora</span>' : 'Guardado'} · ${ev.n} elementos · desde ${esc(ev.created_at.slice(0, 16))}${ev.closed_at ? ' hasta ' + esc(ev.closed_at.slice(0, 16)) : ''}</small></div>
        <div class="td acts">${ev.status === 'archivado' ? `<button type="button" class="btn ghost sm" data-v="${ev.id}">Ver</button><button type="button" class="btn ghost sm" data-r="${ev.id}">Reabrir</button>${admin ? `<button type="button" class="btn danger sm" data-x="${ev.id}">Borrar</button>` : ''}` : ''}</div></div>`).join('')}</div>
        <p class="fhint">«Reabrir» guarda el evento actual en el historial y vuelve a poner en el mapa el elegido.</p>`;
    } catch (err) { el.querySelector('.mdl-b').innerHTML = `<p class="ferr">${esc(err.message)}</p>`; }
  };
  await render();
  el.addEventListener('click', async e => {
    const v = e.target.closest('[data-v]'), r = e.target.closest('[data-r]'), x = e.target.closest('[data-x]');
    try {
      if (v) { S.viewing = +v.dataset.v; close(); await reload(); emit('editmode'); }
      if (r) { await api(`events/${r.dataset.r}/reopen`, { method: 'POST' }); close(); S.viewing = null; await reload(); toast('Evento reabierto'); }
      if (x) { if (x.dataset.arm !== '1') { x.dataset.arm = '1'; x.textContent = '¿Seguro?'; return; } await api(`events/${x.dataset.x}`, { method: 'DELETE' }); toast('Evento borrado'); await render(); }
    } catch (err) { toast(err.message); }
  });
}

async function doImport() {
  try {
    const d = await fetch(window.APP_CONFIG.dataUrl).then(r => r.json());
    const { n, skipped } = await api('import', { method: 'POST', body: { puntos: d.puntos, title: S.feats.length ? undefined : d.tema } });
    await reload(); toast(n ? `${n} puntos cargados${skipped ? ` · ${skipped} ya estaban` : ''}` : 'Todos los puntos del reporte ya estaban en el mapa');
  } catch (err) { toast(err.message); }
}

/* ---------------- espacio de fotos ---------------- */
let stoChecked = 0;
export async function checkStorage(force) {
  if (!canEdit() || (!force && Date.now() - stoChecked < 5 * 60e3)) return;
  stoChecked = Date.now();
  try { const st = await api('storage'); S.storage = st; const w = $('stoWarn'); w.hidden = !(st.pct >= 80); if (st.pct >= 80) w.querySelector('span').textContent = st.pct >= 98 ? `El espacio de fotos está lleno (${st.pct}%). Depura fotos para seguir subiendo.` : `El espacio de fotos está al ${st.pct}%. Es momento de depurar fotos antiguas.`; } catch {}
}
async function openStorage() {
  const { el, close } = modal('Espacio de fotos', '<p class="fhint">Calculando…</p>', { wide: true });
  const render = async st => {
    st = st || await api('storage'); S.storage = st; const admin = S.user?.role === 'admin';
    const mb = x => (x / 1048576).toFixed(1).replace('.', ',');
    el.querySelector('.mdl-b').innerHTML = st.store === 'd1' ? `
      <div class="sto"><div class="sto-h"><b>${mb(st.used)} MB</b> de ${mb(st.limit)} MB · ${st.photos} fotos</div>
      <div class="bar"><i style="width:${Math.min(100, st.pct)}%;background:${st.pct >= 90 ? 'var(--int)' : st.pct >= 80 ? 'var(--res)' : 'var(--ok)'}"></i><span class="mk80"></span></div>
      <p class="fhint">${st.pct >= 80 ? '<b>Superaste el 80%.</b> Depura fotos para no llegar al límite.' : 'Te avisaremos cuando llegues al 80%.'} Base de fotos separada: no ocupa espacio de tus otros proyectos.</p></div>
      ${admin ? `<form class="frm"><h3>Depurar fotos</h3>
        <label class="opt"><input type="radio" name="scope" value="archived" checked><span><b>Fotos de eventos archivados</b><small>Los puntos y el historial se conservan; solo se quitan sus fotos.</small></span></label>
        <label class="opt"><input type="radio" name="scope" value="older"><span><b>Fotos con más de <input name="days" type="number" min="1" max="3650" value="30" class="days"> días</b><small>De cualquier evento, incluido el actual.</small></span></label>
        <label class="ck2"><input type="checkbox" name="sure"> Entiendo que las fotos se borran y no se pueden recuperar</label>
        <p class="ferr" hidden></p>
        <div class="acts"><span class="sp"></span><button type="button" class="btn ghost" data-c>Cerrar</button><button class="btn danger" type="submit">${svg('trash')}Depurar</button></div></form>` : '<p class="fhint">Solo el administrador puede depurar fotos.</p>'}`
      : `<p class="fhint">${st.store === 'r2' ? `Las fotos se guardan en R2 (${st.photos} fotos).` : 'Todavía no hay un almacén de fotos conectado. En Cloudflare, crea una base D1 para fotos y conéctala con el nombre <b>FOTOS</b>.'}</p>`;
    const f = el.querySelector('form'); if (!f) return;
    el.querySelector('[data-c]').onclick = close;
    f.onsubmit = async e => {
      e.preventDefault(); errBox(f); if (!f.sure.checked) return errBox(f, 'Marca la confirmación');
      try { const r = await api('storage/purge', { method: 'POST', body: { scope: f.scope.value, days: +f.days.value } }); toast(`${r.n} fotos depuradas`); await reload(); await render(r); checkStorage(true); } catch (err) { errBox(f, err.message); }
    };
  };
  try { await render(); } catch (err) { el.querySelector('.mdl-b').innerHTML = `<p class="ferr">${esc(err.message)}</p>`; }
}

/* ---------------- historial ---------------- */
async function openHistory() {
  const { el } = modal('Historial de cambios', '<p class="fhint">Cargando…</p>', { wide: true });
  try {
    const { items } = await api('audit');
    el.querySelector('.mdl-b').innerHTML = items.length ? `<div class="tbl">${items.map(i => `<div class="tr"><div class="td when">${esc(fmtT(new Date(i.at.replace(' ', 'T') + 'Z')))}</div><div class="td grow"><b>${esc(i.username)}</b> ${esc(i.action)}${i.detail ? ` · <span class="muted">${esc(i.detail)}</span>` : ''}</div></div>`).join('')}</div>` : '<p class="fhint">Sin cambios todavía.</p>';
  } catch (err) { el.querySelector('.mdl-b').innerHTML = `<p class="ferr">${esc(err.message)}</p>`; }
}

/* ---------------- usuarios (administrador) ---------------- */
async function openUsers() {
  const { el } = modal('Usuarios', '<p class="fhint">Cargando…</p>', { wide: true });
  const render = async () => {
    const { users } = await api('users');
    el.querySelector('.mdl-b').innerHTML = `
      <div class="tbl">${users.map(u => `<div class="tr"><div class="td grow"><b>${esc(u.name || u.username)}</b><small>@${esc(u.username)} · ${u.role === 'admin' ? 'Administrador' : 'Editor'}${u.active ? '' : ' · <span class="pill off">Desactivado</span>'}</small></div>
        <div class="td acts"><button type="button" class="btn ghost sm" data-pw="${u.id}">Nueva contraseña</button>${u.id !== S.user.id ? `<button type="button" class="btn ghost sm" data-ac="${u.id}" data-on="${u.active ? 0 : 1}">${u.active ? 'Desactivar' : 'Activar'}</button><button type="button" class="btn ghost sm" data-ro="${u.id}" data-to="${u.role === 'admin' ? 'editor' : 'admin'}">${u.role === 'admin' ? 'Hacer editor' : 'Hacer admin'}</button>` : ''}</div></div>`).join('')}</div>
      <form class="frm grid add"><h3 class="w">Agregar usuario</h3>
        <label>Usuario<input name="username" required autocapitalize="none" placeholder="sin espacios"></label>
        <label>Nombre<input name="name" placeholder="Para el historial"></label>
        <label>Contraseña inicial<input name="password" type="password" required minlength="10" autocomplete="new-password"></label>
        <label>Rol<select name="role"><option value="editor">Editor</option><option value="admin">Administrador</option></select></label>
        <p class="ferr w" hidden></p>
        <div class="w acts"><span class="sp"></span><button class="btn pri" type="submit">Crear usuario</button></div>
        <p class="fhint w">Editor: agrega, edita y quita puntos, figuras y fotos; archiva eventos. Administrador: además borra eventos y gestiona usuarios.</p>
      </form>`;
    const f = el.querySelector('form.add');
    f.onsubmit = async e => { e.preventDefault(); errBox(f); try { await api('users', { method: 'POST', body: { username: f.username.value, name: f.name.value, password: f.password.value, role: f.role.value } }); toast('Usuario creado'); await render(); } catch (err) { errBox(f, err.message); } };
  };
  try { await render(); } catch (err) { el.querySelector('.mdl-b').innerHTML = `<p class="ferr">${esc(err.message)}</p>`; }
  el.addEventListener('click', async e => {
    const pw = e.target.closest('[data-pw]'), ac = e.target.closest('[data-ac]'), ro = e.target.closest('[data-ro]');
    try {
      if (pw) {
        const row = pw.closest('.tr'); if (row.querySelector('.npw')) return;
        row.insertAdjacentHTML('beforeend', `<form class="npw"><input type="password" name="p" placeholder="Nueva contraseña (10+)" minlength="10" required autocomplete="new-password"><button class="btn pri sm">Guardar</button></form>`);
        const f = row.querySelector('.npw'); f.p.focus();
        f.onsubmit = async ev => { ev.preventDefault(); try { await api(`users/${pw.dataset.pw}`, { method: 'PUT', body: { password: f.p.value } }); toast('Contraseña cambiada'); f.remove(); } catch (err) { toast(err.message); } };
      }
      if (ac) { await api(`users/${ac.dataset.ac}`, { method: 'PUT', body: { active: ac.dataset.on === '1' } }); await render(); }
      if (ro) { await api(`users/${ro.dataset.ro}`, { method: 'PUT', body: { role: ro.dataset.to } }); await render(); }
    } catch (err) { toast(err.message); }
  });
}
