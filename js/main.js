import { S, emit, on } from './state.js';
import { parseT, toast, fmtT, esc } from './util.js';
import { api } from './api.js';
import { initMap, map, fitAll } from './map.js';
import { initMarkers, openPoint } from './markers.js';
import { initSidebar } from './sidebar.js';
import { initFeed } from './feed.js';
import { initTimeline } from './timeline.js';
import { Photos, wirePhotos } from './photos.js';
import { initEditor } from './editor.js';
import { initMeasure } from './measure.js';

const CFG = window.APP_CONFIG;
const get = (u, opt) => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); }).catch(e => { if (opt) return null; throw e; });
let staticData = null;

async function detectServer() {
  try {
    const r = await fetch('/api/me', { credentials: 'same-origin' });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return false;
    const d = await r.json();
    S.user = d.user; S.setup = d.setup; S.maxPhotos = d.maxPhotos || 5; S.photoStore = d.photoStore;
    return true;
  } catch { return false; }
}

export async function loadData() {
  if (S.mode === 'server') {
    const d = await api('state' + (S.viewing ? `?event=${S.viewing}` : ''));
    S.event = d.event; S.feats = d.features; S.photos = d.photos || {};
    S.now = new Date(); S.updated = d.updated_at ? d.updated_at.replace(' ', 'T').slice(0, 16) : null;
    if (S.updated) { const u = new Date(S.updated + 'Z'); S.updated = isNaN(u) ? S.updated : `${u.getFullYear()}-${String(u.getMonth() + 1).padStart(2, '0')}-${String(u.getDate()).padStart(2, '0')}T${String(u.getHours()).padStart(2, '0')}:${String(u.getMinutes()).padStart(2, '0')}`; }
  } else {
    staticData ??= await get(CFG.dataUrl);
    const d = staticData;
    S.event = { title: d.tema, subtitle: 'Perú' };
    S.feats = (d.puntos || []).map(p => ({ ...p, kind: p.kind || 'punto' }));
    S.updated = d.actualizado; S.now = parseT(d.actualizado); S.data = d;
  }
  S.feats.forEach(f => { f._t = parseT(f.t || (f.updated_at || '').replace(' ', 'T')); });
  S.points = S.feats.filter(f => f.kind === 'punto');
  renderHeader();
  emit('data');
}

function renderHeader() {
  document.getElementById('evTitle').textContent = S.event.title || 'Nuevo evento';
  document.getElementById('evSub').textContent = S.event.subtitle || 'Monitor de eventos viales · Perú';
  document.title = `${S.event.title || 'Monitor de eventos viales'} · Perú`;
  document.getElementById('stTime').textContent = S.updated ? `Última actualización ${fmtT(S.updated)}` : 'Sin reportes todavía';
  const vb = document.getElementById('viewBanner');
  vb.hidden = !S.viewing;
  if (S.viewing) vb.querySelector('span').textContent = `Viendo evento archivado: ${S.event.title}`;
}

async function boot() {
  S.mode = (await detectServer()) ? 'server' : 'static';
  const [caps, deps, dists, mines, roads] = await Promise.all([
    get('data/capitales.json', 1), get('data/departamentos.json'), get('data/distritos.json', 1), get('data/minas.json', 1), get('data/vias.json', 1)
  ]);
  S.caps = caps || []; window.__mines = mines || [];
  initMap({ deps, dists, mines, roads });
  await loadData();
  await Photos.init();
  initMarkers();
  initSidebar();
  initFeed();
  initTimeline();
  wirePhotos();
  initEditor({ reload: loadData });
  initMeasure();
  document.getElementById('bPrint').addEventListener('click', () => { document.getElementById('printTitle')?.remove(); const t = document.createElement('div'); t.id = 'printTitle'; t.innerHTML = `<b></b><span></span>`; t.querySelector('b').textContent = S.event.title || 'Monitor de eventos viales'; t.querySelector('span').textContent = `${S.updated ? 'Actualizado ' + fmtT(S.updated) : ''} · ${S.feats.length} elementos`; document.body.prepend(t); setTimeout(() => window.print(), 100); });

  document.getElementById('bHome').addEventListener('click', () => fitAll(S.feats.length ? S.feats : [{ lat: -18.3, lon: -81.3 }, { lat: -0.1, lon: -68.7 }], { maxZoom: 7 }));
  const bl = document.getElementById('bLoc');
  if (!CFG.locate || !navigator.geolocation) bl.remove();
  else bl.addEventListener('click', () => {
    bl.classList.add('on');
    navigator.geolocation.getCurrentPosition(pos => {
      const ll = [pos.coords.latitude, pos.coords.longitude];
      L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#1747b5', fillOpacity: 1 }).addTo(map).bindTooltip('Estás aquí');
      map.flyTo(ll, 12); bl.classList.remove('on');
    }, () => { toast('No se pudo obtener tu ubicación'); bl.classList.remove('on'); }, { enableHighAccuracy: true, timeout: 10000 });
  });
  document.getElementById('viewBack').addEventListener('click', async () => { S.viewing = null; await loadData(); });

  const id = decodeURIComponent(location.hash.slice(1));
  if (id && S.feats.some(p => p.id === id)) setTimeout(() => openPoint(id, 12), 300);

  // refresco automático para quien solo mira el mapa
  if (S.mode === 'server') setInterval(() => { if (!document.hidden && !S.user && !S.viewing) loadData().catch(() => {}); }, 60000);
  if (CFG.pwa && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

boot().catch(e => { console.error(e); toast('No se pudieron cargar los datos del mapa'); });
