import { S, on, emit, visible, canEdit } from './state.js';
import { ESTADOS, ORDER, svg, esc, fmtT, norm, KINDS } from './util.js';
import { map, setRef, fitAll } from './map.js';
import { openPoint } from './markers.js';
import { Photos } from './photos.js';

const $ = id => document.getElementById(id);
const app = () => $('app');
const mobile = () => matchMedia('(max-width:760px)').matches;

export function initSidebar() {
  renderRef(); wireModes(); wireSearch(); wireSheet(); wireGroups(); renderAll();
  on('filters', () => { renderKpis(); renderEstado(); renderRegion(); renderList(); });
  on('data', renderAll);
  on('photos', renderList);
  document.querySelectorAll('[data-all]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.all === 'estado') S.filters.estado = new Set(ORDER); else S.filters.region = null;
    emit('filters');
  }));
}

function renderAll() { renderKpis(); renderEstado(); renderRegion(); renderList(); renderFoot(); }
const inTime = p => !S.time || p._t <= S.time;
const base = p => inTime(p) && (!S.filters.corredor || p.corredor);

function renderKpis() {
  const cnt = k => S.feats.filter(p => p.estado === k && base(p) && (!S.filters.region || S.filters.region.has(p.region))).length;
  const n = ORDER.map(cnt), tot = n.reduce((x, y) => x + y, 0);
  $('sumTotal').innerHTML = `<b>${tot}</b>${tot === 1 ? 'elemento en el mapa' : 'elementos en el mapa'}`;
  $('sumBar').innerHTML = ORDER.map((k, i) => n[i] ? `<button type="button" data-k="${k}" aria-pressed="${S.filters.estado.has(k)}" style="--c:${ESTADOS[k].c};flex:${n[i]}" title="${esc(ESTADOS[k].l)}: ${n[i]}" aria-label="${esc(ESTADOS[k].l)}: ${n[i]}"></button>` : '').join('');
  $('kpis').innerHTML = ORDER.map((k, i) => `<button type="button" class="kpi" data-k="${k}" aria-pressed="${S.filters.estado.has(k)}" style="--c:${ESTADOS[k].c}"><i></i><b>${n[i]}</b><span>${ESTADOS[k].kp}</span></button>`).join('');
  const click = e => { const b = e.target.closest('[data-k]'); if (!b) return; toggleEstado(b.dataset.k, e.shiftKey || e.metaKey); };
  $('kpis').onclick = click; $('sumBar').onclick = click;
  const nCor = S.feats.filter(p => p.corredor && (p.estado === 'interrumpido' || p.estado === 'restringido') && inTime(p)).length;
  $('nCor').textContent = nCor === 1 ? '1 corte' : nCor + ' cortes';
  $('sheetN').textContent = S.feats.filter(visible).length;
}

function toggleEstado(k, only) {
  const f = S.filters.estado;
  if (only || f.size === ORDER.length) { if (f.size === 1 && f.has(k)) S.filters.estado = new Set(ORDER); else S.filters.estado = new Set([k]); }
  else { f.has(k) ? f.delete(k) : f.add(k); if (!f.size) S.filters.estado = new Set(ORDER); }
  emit('filters');
}

function ck(name, val, label, count, checked, sw) {
  return `<label class="ck ${checked ? '' : 'off'}"><input type="checkbox" name="${name}" value="${esc(val)}" ${checked ? 'checked' : ''}>${sw ? `<span class="sw" style="background:${sw}"></span>` : ''}<span class="tx">${esc(label)}</span>${count !== null ? `<span class="ct">${count}</span>` : ''}</label>`;
}

function renderEstado() {
  $('fEstado').innerHTML = ORDER.map(k => ck('estado', k, ESTADOS[k].l, S.feats.filter(p => p.estado === k && base(p)).length, S.filters.estado.has(k), ESTADOS[k].c)).join('');
  $('fEstado').onchange = e => { const k = e.target.value; const f = S.filters.estado; e.target.checked ? f.add(k) : f.delete(k); if (!f.size) S.filters.estado = new Set(ORDER); emit('filters'); };
}

function renderRegion() {
  const regs = [...new Set(S.feats.map(p => p.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const sel = S.filters.region;
  $('fRegion').innerHTML = regs.map(r => {
    const ps = S.feats.filter(p => p.region === r && base(p) && S.filters.estado.has(p.estado));
    const worst = ps.sort((a, b) => ESTADOS[a.estado].rank - ESTADOS[b.estado].rank)[0];
    return ck('region', r, r, ps.length, !sel || sel.has(r), worst ? ESTADOS[worst.estado].c : '#c5cedb');
  }).join('');
  $('fRegion').onchange = e => {
    const r = e.target.value;
    let s = S.filters.region || new Set(regs);
    e.target.checked ? s.add(r) : s.delete(r);
    S.filters.region = s.size === regs.length || !s.size ? null : s;
    emit('filters');
    if (S.filters.region) fitAll(S.feats.filter(p => S.filters.region.has(p.region)), { maxZoom: 9 });
  };
}

function renderRef() {
  const items = [['caps', 'Capitales y pueblos (según zoom)', true], ['dist', 'Límites distritales (al acercar)', true], ['mines', 'Minas y puerto de referencia', true], ['roads', 'Red vial dibujada', !window.APP_CONFIG.tiles]];
  $('fRef').innerHTML = items.map(([k, l, c]) => ck('ref', k, l, null, c)).join('');
  items.forEach(([k, , c]) => setRef(k, c));
  $('fRef').onchange = e => { setRef(e.target.value, e.target.checked); e.target.closest('.ck').classList.toggle('off', !e.target.checked); };
}

function renderList() {
  const ps = S.feats.filter(visible).sort((a, b) => ESTADOS[a.estado].rank - ESTADOS[b.estado].rank || (b._t - a._t));
  $('nList').textContent = `${ps.length} de ${S.feats.length}`;
  $('list').innerHTML = ps.length ? ps.map(p => {
    const st = ESTADOS[p.estado], n = Photos.count(p.id);
    return `<button type="button" class="card" data-id="${p.id}" style="--c:${st.c}"><span class="ci ${p.tipo === 'anuncio' || p.kind !== 'punto' ? 'sq' : ''}">${svg(p.kind === 'punto' ? p.tipo : p.kind)}</span><span>
      <span class="cr"><span>${esc(p.region)}</span>${p.km ? `<span>· km ${esc(p.km)}</span>` : ''}</span>
      <h3>${esc(p.titulo)}</h3><span class="cv">${esc(p.via || (p.kind !== 'punto' ? KINDS[p.kind] : ''))}</span>
      <span class="cm"><span class="pill" style="--pb:${st.bg};--pc:${st.c}"><i></i>${st.k}</span><span class="muted">${fmtT(p.t)}</span>${n ? `<span class="ph-n">${svg('cam')}${n}</span>` : ''}</span></span></button>`;
  }).join('') : `<div class="empty">${S.feats.length ? 'No hay alertas con estos filtros.' : (canEdit() ? 'El mapa está en blanco.<button type="button" class="btn pri imp" data-import>Cargar los puntos del reporte del día</button><small>O usa la barra de edición para añadir puntos, tramos o zonas.</small>' : 'Sin alertas registradas por ahora.')}</div>`;
  $('list').onclick = e => { const c = e.target.closest('.card'); if (!c) return; if (mobile()) sheet(false); openPoint(c.dataset.id); };
}

function renderFoot() {
  const d = S.data;
  if (S.mode === 'server' || !d) { $('footNote').innerHTML = 'Ubicación por kilómetro, puente o localidad; los marcados con <b>GPS</b> vienen de fotos de campo. Verifica en SUTRAN antes de despachar unidades.'; $('src').innerHTML = '<li>Capitales de distrito: <a href="https://github.com/jmcastagnetto/ubigeo-peru-aumentado" target="_blank" rel="noopener">ubigeo-peru-aumentado</a> (INEI)</li><li>Límites 2022: <a href="https://github.com/ccalobeto/pe-atlas" target="_blank" rel="noopener">pe-atlas</a> (INEI)</li>'; return; }
  $('footNote').innerHTML = `Bloqueos y protestas por el Reinfo reportados desde el ${esc(fmtT(d.ventana_desde))}. Ubicación por kilómetro, puente o localidad; los marcados con <b>GPS</b> vienen de fotos de campo. Verifica en SUTRAN antes de despachar unidades.`;
  $('src').innerHTML = Object.values(d.fuentes).map(f => f.url ? `<li><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.titulo)}</a></li>` : `<li>${esc(f.titulo)}</li>`).join('') +
    '<li>Capitales de distrito: <a href="https://github.com/jmcastagnetto/ubigeo-peru-aumentado" target="_blank" rel="noopener">ubigeo-peru-aumentado</a> (INEI)</li><li>Límites 2022: <a href="https://github.com/ccalobeto/pe-atlas" target="_blank" rel="noopener">pe-atlas</a> (INEI)</li>';
}

function wireModes() {
  const mc = $('mCor');
  mc.addEventListener('click', () => {
    S.filters.corredor = !S.filters.corredor; mc.setAttribute('aria-pressed', S.filters.corredor); emit('filters');
    if (S.filters.corredor) { if (mobile()) sheet(false); fitAll(S.feats.filter(p => p.corredor).concat((window.__mines || []).slice(0, 3)), { maxZoom: 10, pad: 0.25 }); }
  });
}

function wireSearch() {
  const q = $('q'), qr = $('qr'), qx = $('qx'); let items = [], sel = -1;
  const pick = it => {
    qr.hidden = true; q.blur(); if (mobile()) sheet(false);
    if (it.p) { openPoint(it.p.id, 12); return; }
    map.flyTo(it.ll, it.lv === 2 ? 12.5 : 11, { duration: 0.8 });
    map.once('moveend', () => L.popup({ className: 'qpop', closeButton: false, offset: [0, -4] }).setLatLng(it.ll).setContent(esc(it.n)).openOn(map));
  };
  const run = () => {
    const v = norm(q.value.trim()); qx.hidden = !q.value; if (v.length < 2) { qr.hidden = true; return; }
    const pts = S.feats.filter(p => norm(`${p.titulo} ${p.region} ${p.distrito} ${p.via}`).includes(v)).slice(0, 5).map(p => ({ p, n: p.titulo, s: `${ESTADOS[p.estado].k} · ${p.region}` }));
    const caps = S.caps.filter(c => norm(c[0]).startsWith(v) || norm(c[4]).startsWith(v)).slice(0, 8).map(c => ({ ll: [c[1], c[2]], lv: c[3], n: c[0], s: `${c[3] === 0 ? 'Capital de departamento' : c[3] === 1 ? 'Capital de provincia' : 'Distrito ' + c[4]} · ${c[5]}, ${c[6]}` }));
    items = pts.concat(caps); sel = -1;
    qr.innerHTML = items.length ? items.map((it, i) => `<button type="button" role="option" data-i="${i}"><span class="qi" ${it.p ? `style="background:${ESTADOS[it.p.estado].bg};color:${ESTADOS[it.p.estado].c}"` : ''}>${svg(it.p ? (it.p.kind === 'punto' ? it.p.tipo : it.p.kind) : 'town')}</span><span><b>${esc(it.n)}</b><small>${esc(it.s)}</small></span></button>`).join('') : '<div class="qe">Sin resultados</div>';
    qr.hidden = false;
  };
  q.addEventListener('input', run);
  q.addEventListener('focus', () => { if (mobile()) sheet(true); if (q.value) run(); });
  q.addEventListener('keydown', e => {
    if (qr.hidden) return; const bs = qr.querySelectorAll('button');
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, bs.length - 1); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); e.preventDefault(); }
    else if (e.key === 'Enter') { const it = items[Math.max(sel, 0)]; if (it) pick(it); return; }
    else if (e.key === 'Escape') { qr.hidden = true; return; } else return;
    bs.forEach((b, i) => b.classList.toggle('on', i === sel)); bs[sel]?.scrollIntoView({ block: 'nearest' });
  });
  qr.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) pick(items[+b.dataset.i]); });
  qx.addEventListener('click', () => { q.value = ''; qx.hidden = true; qr.hidden = true; q.focus(); });
  document.addEventListener('click', e => { if (!e.target.closest('.search')) qr.hidden = true; });
}

function wireGroups() {
  let shut = {}; try { shut = JSON.parse(localStorage.getItem('secciones') || '{}'); } catch (e) {}
  document.querySelectorAll('.grp[data-sec]').forEach(g => {
    const t = g.querySelector('.grp-t'), k = g.dataset.sec;
    const set = v => { g.classList.toggle('shut', v); t.setAttribute('aria-expanded', !v); };
    set(!!shut[k]);
    t.addEventListener('click', () => { const v = !g.classList.contains('shut'); set(v); shut[k] = v; try { localStorage.setItem('secciones', JSON.stringify(shut)); } catch (e) {} });
  });
  const bs = $('bSide');
  const setSide = v => { app().classList.toggle('noside', v); bs.classList.toggle('on', v); bs.setAttribute('aria-label', v ? 'Mostrar panel' : 'Ocultar panel'); setTimeout(() => map.invalidateSize(), 220); };
  bs.addEventListener('click', () => { const v = !app().classList.contains('noside'); setSide(v); try { localStorage.setItem('panel', v ? '0' : '1'); } catch (e) {} });
  try { if (localStorage.getItem('panel') === '0' && !mobile()) setSide(true); } catch (e) {}
}

export function sheet(open) {
  app().classList.toggle('sheet', open);
  if (!open) document.activeElement?.blur?.();
}

function wireSheet() {
  $('sheetBtn').addEventListener('click', () => sheet(true));
  const g = $('grab'); let y0 = null, dy = 0;
  g.addEventListener('click', () => sheet(!app().classList.contains('sheet')));
  g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sheet(!app().classList.contains('sheet')); } });
  const side = $('side');
  side.addEventListener('touchstart', e => { if (e.target.closest('.side-body') && $('sideBody').scrollTop > 0) return; y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
  side.addEventListener('touchmove', e => { if (y0 === null) return; dy = e.touches[0].clientY - y0; if (dy > 0) side.style.transform = `translateY(${dy}px)`; }, { passive: true });
  side.addEventListener('touchend', () => { if (y0 === null) return; side.style.transform = ''; if (dy > 90) sheet(false); y0 = null; });
  map.on('click', () => { if (mobile()) sheet(false); });
}
