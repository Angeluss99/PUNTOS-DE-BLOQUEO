import { S, emit, on } from './state.js';
import { esc, svg, toast } from './util.js';

const CFG = window.APP_CONFIG;
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
export let map;
export const REF = {};

const BASES = [
  { id: 'satn', name: 'Satélite con vías y nombres', sw: 'linear-gradient(135deg,#3d4a2f,#7a6a45)', lite: false, tiles: true,
    make: () => L.layerGroup([
      L.tileLayer(ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, className: 'tl-sat', attribution: 'Imágenes © Esri, Maxar, Earthstar · Vías © Esri, HERE, OSM' }),
      L.tileLayer(ESRI + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 }),
      L.tileLayer(ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 })]) },
  { id: 'sat', name: 'Satélite', sw: 'linear-gradient(135deg,#26331f,#5a5236)', lite: false, tiles: true,
    make: () => L.tileLayer(ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, className: 'tl-sat', attribution: 'Imágenes © Esri, Maxar, Earthstar Geographics' }) },
  { id: 'osm', name: 'OSM Estándar', sw: 'linear-gradient(135deg,#f2efe9,#d7e8c4)', lite: true, tiles: true,
    make: () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© colaboradores de OpenStreetMap' }) },
  { id: 'hot', name: 'OSM Humanitario', sw: 'linear-gradient(135deg,#f4ead8,#e9b48a)', lite: true, tiles: true,
    make: () => L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', { maxZoom: 19, subdomains: 'abc', attribution: '© OpenStreetMap, Humanitarian OSM Team' }) },
  { id: 'vec', name: 'Vectorial claro', sw: 'linear-gradient(135deg,#fdfcf9,#e9e2d3)', lite: true, tiles: false, make: () => vectorBase('#fdfcf9', '#c8bfa9', '#fcefec') },
  { id: 'vecg', name: 'Vectorial gris', sw: 'linear-gradient(135deg,#eef1f4,#cfd6de)', lite: true, tiles: false, make: () => vectorBase('#eef1f4', '#a9b3be', '#e3e7ec') }
];
let cur = null, curId = null, tileErr = 0;

function vectorBase(fill, stroke, hotFill) {
  const hot = hotRegions();
  return L.geoJSON(REF.deps, { interactive: false, style: f => ({ color: stroke, weight: 1, fillColor: hot.has(f.properties.n) ? hotFill : fill, fillOpacity: 1 }) });
}
const nk = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function hotRegions() { return new Set(S.points.filter(p => p.estado === 'interrumpido' || p.estado === 'restringido').map(p => nk(p.region))); }

export function initMap(refs) {
  Object.assign(REF, refs);
  map = L.map('map', { zoomControl: false, zoomSnap: 0.25, worldCopyJump: false, attributionControl: true, minZoom: 4, maxZoom: 18, maxBounds: [[-25, -95], [5, -55]] });
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  map.createPane('ref'); map.getPane('ref').style.zIndex = 420; map.getPane('ref').style.pointerEvents = 'none';
  map.createPane('labels'); map.getPane('labels').style.zIndex = 560; map.getPane('labels').style.pointerEvents = 'none';
  map.fitBounds([[-18.4, -81.4], [-0.1, -68.6]]);
  const zc = () => { const z = map.getZoom(); map.getContainer().classList.toggle('zfar', z < 8); map.getContainer().classList.toggle('zmid', z >= 8 && z < 11); };
  map.on('zoomend', zc); zc();

  const avail = BASES.filter(b => CFG.tiles || !b.tiles);
  const first = avail.find(b => b.id === (CFG.tiles ? CFG.defaultBase : 'vec')) || avail[0];
  setBase(first.id);
  buildPicker(avail);
  buildRefLayers();
  return map;
}

export function setBase(id) {
  const b = BASES.find(x => x.id === id); if (!b) return;
  if (cur) map.removeLayer(cur);
  cur = b.make(); curId = id; tileErr = 0;
  cur.addTo(map); if (cur.bringToBack) cur.bringToBack();
  if (b.tiles) {
    const layers = cur.eachLayer ? (() => { const a = []; cur.eachLayer(l => a.push(l)); return a; })() : [cur];
    (layers.length ? layers : [cur]).forEach(l => l.on && l.on('tileerror', () => {
      if (++tileErr === 12 && curId === id) { toast('No se pudo cargar el mapa en línea. Se usa el mapa vectorial.'); setBase('vec'); }
    }));
  }
  document.getElementById('app').classList.toggle('lite', b.lite);
  document.querySelectorAll('.base').forEach(x => x.classList.toggle('on', x.dataset.id === id));
  REF.depLine && REF.depLine.setStyle(depStyle);
}

function buildPicker(avail) {
  const box = document.getElementById('baseList');
  box.innerHTML = avail.map(b => `<button type="button" class="base" data-id="${b.id}"><span class="sw" style="background:${b.sw}"></span><b>${esc(b.name)}</b></button>`).join('') +
    `<label class="glt"><span><b>Efecto cristal</b><small>Paneles translúcidos</small></span><input type="checkbox" id="glassT" role="switch"></label>`;
  const gt = box.querySelector('#glassT'); let g = true; try { g = localStorage.getItem('glass') !== '0'; } catch (e) {}
  gt.checked = g; document.getElementById('app').classList.toggle('glass', g);
  gt.addEventListener('change', () => { document.getElementById('app').classList.toggle('glass', gt.checked); try { localStorage.setItem('glass', gt.checked ? '1' : '0'); } catch (e) {} });
  box.addEventListener('click', e => { const t = e.target.closest('.base'); if (t) { setBase(t.dataset.id); } });
  const btn = document.getElementById('bBase'), pk = document.getElementById('basePick');
  btn.addEventListener('click', () => { const o = pk.hidden; pk.hidden = !o; btn.setAttribute('aria-expanded', o); });
  map.on('click', () => { pk.hidden = true; btn.setAttribute('aria-expanded', false); });
  document.querySelectorAll('.base').forEach(x => x.classList.toggle('on', x.dataset.id === curId));
}

function depStyle(f) {
  const hot = hotRegions(), lite = document.getElementById('app').classList.contains('lite'), h = hot.has(f.properties.n);
  return { color: h ? '#e5383b' : (lite ? '#9aa3ad' : '#ffffff'), weight: h ? 2.2 : 1, opacity: h ? .9 : .55, dashArray: h ? null : '4 5', fill: false };
}

function buildRefLayers() {
  REF.depLine = L.geoJSON(REF.deps, { pane: 'ref', interactive: false, style: depStyle }).addTo(map);
  REF.gDist = L.layerGroup();
  REF.distLayer = L.geoJSON(REF.dists, { pane: 'ref', interactive: false, style: { color: '#ffffff', weight: .6, opacity: .45, fill: false } });
  REF.gCaps = L.layerGroup().addTo(map);
  REF.gRoads = L.layerGroup();
  if (REF.roads) {
    L.geoJSON(REF.roads, { pane: 'ref', interactive: false, style: f => ({ color: '#fff', weight: f.properties.t === 'n' ? 6 : 4.5, opacity: .9 }) }).addTo(REF.gRoads);
    L.geoJSON(REF.roads, { pane: 'ref', interactive: false, style: f => ({ color: f.properties.t === 'n' ? '#e07b2a' : '#9c8f78', weight: f.properties.t === 'n' ? 3 : 2 }) }).addTo(REF.gRoads);
  }
  if (!CFG.tiles) REF.gRoads.addTo(map);
  REF.gMines = L.layerGroup().addTo(map);
  (REF.mines || []).forEach(m => {
    L.marker([m.lat, m.lon], { zIndexOffset: -200, keyboard: false, title: `${m.nombre} (${m.operador})`,
      icon: L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13], html: `<div class="mine"><i>${svg('mina')}</i><span>${esc(m.nombre)} <small>${esc(m.operador)} · ${esc(m.nota.split(' · ')[0])}</small></span></div>` }) }).addTo(REF.gMines);
  });
  REF.showDist = true;
  on('data', () => REF.depLine.setStyle(depStyle));
  map.on('zoomend moveend', refreshRef);
  refreshRef();
}

export function refreshRef() {
  const z = map.getZoom();
  if (REF.showDist && z >= 8.5) { if (!REF.gDist.hasLayer(REF.distLayer)) REF.gDist.addLayer(REF.distLayer); if (!map.hasLayer(REF.gDist)) REF.gDist.addTo(map); }
  else REF.gDist.clearLayers();
  REF.gMines.eachLayer(l => { const el = l.getElement && l.getElement(); if (el) el.querySelector('span').style.display = z >= 6.5 ? '' : 'none'; });
  REF.gCaps.clearLayers();
  if (!REF.showCaps) return;
  const b = map.getBounds().pad(0.05), lv = z >= 9.75 ? 2 : z >= 7.5 ? 1 : 0; let n = 0;
  for (const c of S.caps) {
    if (c[3] > lv || !b.contains([c[1], c[2]])) continue; if (++n > 260) break;
    L.marker([c[1], c[2]], { pane: 'labels', interactive: false, keyboard: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="cp l${c[3]}"><i></i>${esc(c[0])}</div>` }) }).addTo(REF.gCaps);
  }
}

export function setRef(key, on) {
  if (key === 'caps') { REF.showCaps = on; refreshRef(); }
  if (key === 'dist') { REF.showDist = on; refreshRef(); }
  if (key === 'roads') on ? REF.gRoads.addTo(map) : map.removeLayer(REF.gRoads);
  if (key === 'mines') on ? REF.gMines.addTo(map) : map.removeLayer(REF.gMines);
  emit('ref', { key, on });
}

export function fitAll(pts, opts = {}) {
  if (!pts.length) return;
  const b = L.latLngBounds(pts.map(p => [p.lat, p.lon]));
  map.flyToBounds(b.pad(opts.pad ?? 0.12), { duration: 0.8, maxZoom: opts.maxZoom ?? 11 });
}
