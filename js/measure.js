// Herramienta para medir distancias (disponible para todos, no se guarda).
import { map } from './map.js';
import { distKm, fmtKm } from './util.js';

let on = false, pts = [], layer = null;
const $ = id => document.getElementById(id);

export function initMeasure() {
  const b = $('bMeasure'), box = $('measure');
  b.addEventListener('click', () => toggle(!on));
  box.addEventListener('click', e => { const a = e.target.closest('[data-m]'); if (!a) return; if (a.dataset.m === 'undo') { pts.pop(); draw(); } if (a.dataset.m === 'clear') { pts = []; draw(); } if (a.dataset.m === 'close') toggle(false); });
  map.on('click', e => { if (!on || document.getElementById('app').classList.contains('picking')) return; pts.push([e.latlng.lat, e.latlng.lng]); draw(); });
  document.addEventListener('keydown', e => { if (on && e.key === 'Escape') toggle(false); });
}
function toggle(v) {
  on = v; $('bMeasure').classList.toggle('on', v); $('measure').hidden = !v;
  document.getElementById('app').classList.toggle('measuring', v);
  if (!v) { pts = []; if (layer) { map.removeLayer(layer); layer = null; } } else draw();
}
function draw() {
  if (layer) map.removeLayer(layer);
  layer = L.layerGroup().addTo(map);
  if (pts.length > 1) {
    L.polyline(pts, { color: '#fff', weight: 6, opacity: .9 }).addTo(layer);
    L.polyline(pts, { color: '#0f1b2d', weight: 3, dashArray: '8 6' }).addTo(layer);
  }
  let acc = 0;
  pts.forEach((p, i) => {
    if (i) acc += distKm([pts[i - 1], p]);
    L.circleMarker(p, { radius: 5, color: '#fff', weight: 2, fillColor: '#0f1b2d', fillOpacity: 1, interactive: false }).addTo(layer);
    if (i) L.marker(p, { interactive: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="ml">${fmtKm(acc)}</div>` }) }).addTo(layer);
  });
  $('measure').innerHTML = `<span><svg viewBox="0 0 24 24"><path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/></svg><b>${pts.length > 1 ? fmtKm(acc) : 'Medir distancia'}</b><small>${pts.length ? 'toca para añadir puntos' : 'toca el mapa para empezar'}</small></span>
    <button type="button" class="btn ghost sm" data-m="undo" ${pts.length ? '' : 'disabled'}>Deshacer</button><button type="button" class="btn ghost sm" data-m="clear" ${pts.length ? '' : 'disabled'}>Limpiar</button><button type="button" class="btn pri sm" data-m="close">Cerrar</button>`;
}
