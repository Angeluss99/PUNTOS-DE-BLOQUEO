import { S, on, emit } from './state.js';
import { ESTADOS, svg, esc, fmtT, ago } from './util.js';
import { openPoint } from './markers.js';
import { fitAll } from './map.js';

const KEY = 'feed-vistos';
let hidden = new Set();
try { hidden = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...hidden].slice(-300))); } catch (e) {} };
const sig = p => `${p.id}@${p.t || p.updated_at}`;   // si el punto se actualiza, vuelve a aparecer

export function initFeed() {
  const feed = document.getElementById('feed'), h = document.getElementById('feedH');
  h.addEventListener('click', () => { feed.classList.toggle('closed'); h.setAttribute('aria-expanded', !feed.classList.contains('closed')); });
  if (matchMedia('(max-width:1280px)').matches) { feed.classList.add('closed'); h.setAttribute('aria-expanded', false); }
  document.getElementById('feedB').addEventListener('click', e => {
    const x = e.target.closest('.fx'); if (x) { e.stopPropagation(); hidden.add(x.dataset.s); save(); render(); return; }
    if (e.target.closest('.fclr')) { S.feats.forEach(p => hidden.add(sig(p))); save(); render(); return; }
    if (e.target.closest('.fall')) { hidden.clear(); save(); render(); return; }
    const b = e.target.closest('.fi'); if (b) openPoint(b.dataset.id);
  });
  render(); on('filters', render); on('data', () => { render(); hero(); });
  hero();
  document.getElementById('hero').addEventListener('click', () => {
    S.filters.estado = new Set(['interrumpido', 'restringido']); emit('filters');
    fitAll(S.feats.filter(p => p.estado === 'interrumpido' || p.estado === 'restringido'), { maxZoom: 9 });
  });
}

function render() {
  const now = S.time || S.now;
  const all = S.feats.filter(p => p._t <= now).sort((a, b) => b._t - a._t);
  const ps = all.filter(p => !hidden.has(sig(p))).slice(0, 8);
  document.getElementById('feedN').textContent = ps.length;
  const B = document.getElementById('feedB');
  if (!ps.length) { B.innerHTML = `<p class="fe">Sin alertas nuevas${all.length ? ' · <button type="button" class="fall">Mostrar todas</button>' : ''}</p>`; return; }
  B.innerHTML = ps.map(p => {
    const st = ESTADOS[p.estado] || ESTADOS.interrumpido, fresh = (now - p._t) < 3 * 3600e3;
    const lugar = p.distrito ? p.distrito.replace(' · ', ', ') : (p.region || '');
    return `<div class="fi" role="button" tabindex="0" data-id="${esc(p.id)}" style="--c:${st.c};--cb:${st.bg}">
      <span class="ci">${svg(p.kind === 'punto' ? p.tipo : p.kind)}</span>
      <span class="ft"><small>${fresh ? 'Nueva alerta' : 'Alerta'} · ${esc(fresh ? fmtT(p.t, false) : fmtT(p.t))}</small><b>${esc(p.titulo)}${p.km && !/km/i.test(p.titulo) ? ` · km ${esc(p.km)}` : ''}</b>
      <span class="fm"><span class="fp">${esc(st.l)}</span><span>${esc(lugar)}</span></span></span>
      <button type="button" class="fx" data-s="${esc(sig(p))}" aria-label="Ocultar esta alerta">×</button></div>`;
  }).join('') + `<button type="button" class="fclr">Limpiar</button>`;
}

function hero() {
  const act = S.feats.filter(p => p.estado === 'interrumpido' || p.estado === 'restringido');
  const last = S.feats.filter(p => p._t <= S.now).sort((a, b) => b._t - a._t)[0];
  const el = document.getElementById('hero');
  el.hidden = !S.feats.length;
  el.querySelector('b').textContent = act.length ? `${act.length} vía${act.length === 1 ? '' : 's'} con tránsito cortado` : 'Sin cortes activos';
  el.querySelector('small').textContent = last ? `Último reporte: ${last.titulo} · ${ago(last.t || '', S.now)}` : '';
}
