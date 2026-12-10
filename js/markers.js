import { S, on, emit, visible, canEdit } from './state.js';
import { ESTADOS, svg, esc, fmtT, KINDS, TIPOS, distKm, fmtKm, fmtMin, midpoint } from './util.js';
import { map } from './map.js';
import { Photos } from './photos.js';

let cluster, shapes;
const MK = new Map();   // id -> marcador o figura

const pinHTML = p => {
  const st = ESTADOS[p.estado] || ESTADOS.interrumpido;
  return `<div class="pin ${p.estado}" style="--c:${st.c}"><div class="pi ${p.tipo === 'anuncio' ? 'sq' : ''}">${svg(TIPOS[p.tipo] ? p.tipo : 'otro')}</div>${p.gps ? '<span class="gps">GPS</span>' : ''}</div>`;
};
const popOpts = { className: 'pcard', maxWidth: 320, minWidth: 260, autoPanPaddingTopLeft: [20, 90], autoPanPaddingBottomRight: [20, 90] };

export function initMarkers() {
  cluster = L.markerClusterGroup({
    showCoverageOnHover: false, maxClusterRadius: 46, disableClusteringAtZoom: 9, spiderfyOnMaxZoom: true,
    iconCreateFunction: c => {
      const ms = c.getAllChildMarkers();
      const worst = ms.map(m => m.options.p).sort((a, b) => (ESTADOS[a.estado]?.rank ?? 9) - (ESTADOS[b.estado]?.rank ?? 9))[0];
      return L.divIcon({ className: '', iconSize: [44, 44], html: `<div class="clu" style="--c:${(ESTADOS[worst.estado] || ESTADOS.interrumpido).c}">${ms.length}</div>` });
    }
  });
  shapes = L.featureGroup().addTo(map);
  map.addLayer(cluster);
  build();
  on('data', build);
  on('filters', refreshMarkers);
  on('photos', id => { const m = MK.get(id); if (m && m.isPopupOpen && m.isPopupOpen()) m.setPopupContent(popupHTML(S.feats.find(p => p.id === id))); });
  on('editmode', build);
}

const pill = (ll, html, cls, col) => L.marker(ll, { keyboard: false, zIndexOffset: 300, icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="rl ${cls}" style="--c:${col}">${html}</div>` }) });
export function routeLabels(geom, col, meta, extra = []) {
  const d = meta?.dist_km ?? distKm(geom);
  return [
    pill(geom[0], '<i class="rl-s"></i>Inicio', 'rl-a', col),
    pill(geom[geom.length - 1], '<i class="rl-e"></i>Fin', 'rl-b', col),
    pill(midpoint(geom), `${fmtKm(d)}${meta?.dur_min ? ` · ${fmtMin(meta.dur_min)}` : ''}`, 'rl-m', col),
    ...extra
  ];
}
function shapeLayer(f) {
  const st = ESTADOS[f.estado] || ESTADOS.interrumpido;
  if (f.kind === 'zona') return L.polygon(f.geom, { color: st.c, weight: 2.5, fillColor: st.c, fillOpacity: .16, dashArray: f.meta?.shape === 'circle' ? '6 5' : null });
  const alt = f.kind === 'alterna', col = alt ? '#0891b2' : st.c;
  return L.featureGroup([
    L.polyline(f.geom, { color: col, weight: 12, opacity: .22, lineCap: 'round', lineJoin: 'round' }),
    L.polyline(f.geom, { color: '#ffffff', weight: 7, opacity: .95, lineCap: 'round', lineJoin: 'round' }),
    L.polyline(f.geom, { color: col, weight: 4.5, opacity: 1, dashArray: alt ? '1 9' : null, lineCap: 'round', lineJoin: 'round', className: alt ? 'alt-flow' : 'rt-flow' }),
    ...routeLabels(f.geom, col, f.meta)
  ]);
}
function textLayer(f) {
  const st = ESTADOS[f.estado] || ESTADOS.normal;
  return L.marker([f.lat, f.lon], { p: f, keyboard: true, title: f.titulo, icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="mtext" style="--c:${st.c}">${esc(f.titulo)}</div>` }) });
}

function build() {
  const open = S.selected;
  map.closePopup();
  cluster.clearLayers(); shapes.clearLayers(); MK.clear();
  const edit = canEdit();
  S.feats.forEach(p => {
    let m;
    if (p.kind === 'punto') {
      const rank = ESTADOS[p.estado]?.rank ?? 4;
      m = L.marker([p.lat, p.lon], { p, title: p.titulo, riseOnHover: true, draggable: edit, zIndexOffset: 400 - rank * 100,
        icon: L.divIcon({ className: '', iconSize: [36, 36], iconAnchor: [18, 18], popupAnchor: [0, -18], html: pinHTML(p) }) });
      if (edit) m.on('dragend', () => { const ll = m.getLatLng(); emit('moved', { p, lat: ll.lat, lon: ll.lng }); });
    } else if (p.kind === 'texto') {
      m = textLayer(p);
      if (edit) { m.options.draggable = true; m.on('dragend', () => { const ll = m.getLatLng(); emit('moved', { p, lat: ll.lat, lon: ll.lng }); }); }
    } else {
      if (!Array.isArray(p.geom) || p.geom.length < 2) return;
      m = shapeLayer(p); m.options.p = p;
    }
    m.bindPopup(() => popupHTML(p), popOpts);
    m.on('popupopen', () => { S.selected = p.id; m.getElement?.()?.querySelector('.pin')?.classList.add('sel'); history.replaceState(null, '', '#' + p.id); emit('select', p); });
    m.on('popupclose', () => { m.getElement?.()?.querySelector('.pin')?.classList.remove('sel'); if (S.selected === p.id) { S.selected = null; history.replaceState(null, '', location.pathname + location.search); } });
    MK.set(p.id, m);
  });
  refreshMarkers();
  if (open && MK.has(open)) setTimeout(() => openPoint(open, map.getZoom()), 50);
}

export function refreshMarkers() {
  cluster.clearLayers(); shapes.clearLayers();
  const vis = S.feats.filter(visible);
  cluster.addLayers(vis.filter(p => p.kind === 'punto').map(p => MK.get(p.id)).filter(Boolean));
  vis.filter(p => p.kind !== 'punto').forEach(p => { const m = MK.get(p.id); if (m) { shapes.addLayer(m); if (p.kind === 'texto' && canEdit() && m.dragging) m.dragging.enable(); } });
}

export function openPoint(id, zoom = 11) {
  const p = S.feats.find(x => x.id === id), m = MK.get(id); if (!p || !m) return;
  if (!visible(p)) { S.filters.estado.add(p.estado); S.filters.region = null; S.filters.corredor = false; S.time = null; emit('filters'); }
  if (p.kind === 'texto') { map.flyTo([p.lat, p.lon], Math.max(zoom, map.getZoom()), { duration: .8 }); map.once('moveend', () => m.openPopup()); return; }
  if (p.kind !== 'punto') { map.flyToBounds(m.getBounds().pad(.3), { duration: .8, maxZoom: 13 }); map.once('moveend', () => m.openPopup(m.getBounds().getCenter())); return; }
  map.flyTo([p.lat, p.lon], Math.max(zoom, map.getZoom()), { duration: 0.8 });
  map.once('moveend', () => cluster.zoomToShowLayer(m, () => m.openPopup()));
}

function popupHTML(p) {
  if (!p) return '';
  const st = ESTADOS[p.estado] || ESTADOS.interrumpido;
  const facts = [
    p.via && ['Vía', p.via, p.km ? '' : 'w'],
    p.km && ['Kilómetro', p.km, ''],
    p.distrito && ['Distrito', p.distrito, 'w'],
    p.t && [p.t_tipo || 'Hora', fmtT(p.t), ''],
    p.detenidos && ['Vehículos detenidos', p.detenidos, ''],
    (p.kind === 'tramo' || p.kind === 'alterna') && p.geom && ['Distancia', fmtKm(p.meta?.dist_km ?? distKm(p.geom)), ''],
    p.meta?.dur_min && ['Tiempo estimado', fmtMin(p.meta.dur_min), ''],
    p.meta?.shape === 'circle' && ['Radio', fmtKm(p.meta.radius_m / 1000), '']
  ].filter(Boolean);
  { let col = 0; facts.forEach((f, i) => { if (f[2] === 'w') { col = 0; return; } const next = facts[i + 1]; if (col === 0 && (!next || next[2] === 'w')) f[2] = 'w'; else col = (col + 1) % 2; }); }
  const ph = Photos.list(p.id), edit = canEdit();
  const url = location.origin + location.pathname + '#' + p.id;
  const wa = `*${p.titulo}*${p.region ? ` (${p.region})` : ''}\n${st.l}${p.t ? ' · ' + fmtT(p.t) : ''}\n${p.descripcion || ''}\n${url}`;
  const canAdd = Photos.canAdd() && ph.length < S.maxPhotos;
  return `<div style="--c:${st.c}">
   <div class="pc-top"><div class="pc-row"><span class="pc-ic">${svg(p.kind === 'punto' ? (TIPOS[p.tipo] ? p.tipo : 'otro') : p.kind === 'zona' && p.meta?.shape ? (p.meta.shape === 'circle' ? 'circle' : 'rect') : p.kind)}</span><span><span class="pc-st">${p.kind === 'punto' ? st.k : esc(KINDS[p.kind]) + (p.kind === 'texto' ? '' : ' · ' + st.k)}</span><h3>${esc(p.titulo)}</h3></span></div>${p.region || p.corredor ? `<p>${esc(p.region || '')}${p.corredor ? (p.region ? ' · ' : '') + 'Corredor minero' : ''}</p>` : ''}</div>
   <div class="pc-b">
    ${facts.length ? `<div class="pc-facts">${facts.map(([k, v, w]) => `<div class="pc-f ${w}"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
    ${p.descripcion ? `<p class="pc-d">${esc(p.descripcion)}</p>` : ''}
    <div class="pc-ph">${ph.map((x, j) => `<button type="button" class="th" data-pid="${esc(p.id)}" data-j="${j}" aria-label="Ver foto ${j + 1}"><img src="${esc(x.url)}" alt="" loading="lazy"></button>`).join('')}</div>
    <div class="pc-act">
     ${canAdd ? `<label class="btn pri">${svg('cam')}Añadir foto<input type="file" accept="image/*" multiple data-pid="${esc(p.id)}"></label>` : ''}
     <a class="btn wa" href="https://wa.me/?text=${encodeURIComponent(wa)}" target="_blank" rel="noopener">${svg('wa')}Compartir</a>
    </div>
    ${edit ? `<div class="pc-act ed"><button type="button" class="btn ghost" data-edit="${esc(p.id)}">${svg('edit')}Editar</button><button type="button" class="btn danger" data-del="${esc(p.id)}">${svg('trash')}Quitar</button></div>` : ''}
    ${Photos.canAdd() ? `<p class="pc-note">${ph.length}/${S.maxPhotos} fotos${p.kind === 'punto' ? ' · arrastra el ícono para moverlo' : ''}</p>` : ''}
   </div></div>`;
}
