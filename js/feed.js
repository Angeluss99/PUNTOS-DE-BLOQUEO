import { S, on } from './state.js';
import { ESTADOS, svg, esc, fmtT, ago } from './util.js';
import { openPoint } from './markers.js';

export function initFeed() {
  const feed = document.getElementById('feed'), h = document.getElementById('feedH');
  h.addEventListener('click', () => { feed.classList.toggle('closed'); h.setAttribute('aria-expanded', !feed.classList.contains('closed')); });
  if (matchMedia('(max-width:1280px)').matches) { feed.classList.add('closed'); h.setAttribute('aria-expanded', false); }
  document.getElementById('feedB').addEventListener('click', e => { const b = e.target.closest('.fi'); if (b) openPoint(b.dataset.id); });
  render(); on('filters', render); on('data', render);
}

function render() {
  const now = S.time || S.now;
  const ps = S.feats.filter(p => p._t <= now).sort((a, b) => b._t - a._t).slice(0, 6);
  document.getElementById('feedN').textContent = ps.length;
  if (!ps.length) { document.getElementById('feedB').innerHTML = '<p class="fe">Sin reportes todavía</p>'; return; }
  document.getElementById('feedB').innerHTML = ps.map(p => {
    const st = ESTADOS[p.estado];
    return `<button type="button" class="fi" data-id="${p.id}" style="--c:${st.c}"><span class="ci">${svg(p.kind === 'punto' ? p.tipo : p.kind)}</span><span><small>${esc(st.k)} · ${esc(ago(p.t, now))}</small><b>${esc(p.titulo)}</b><span>${esc(p.region)} · ${esc(fmtT(p.t, false))}</span></span></button>`;
  }).join('');
}
