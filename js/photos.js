// Fotos por punto, guardadas en el dispositivo (IndexedDB). Si el navegador no lo permite, quedan en memoria.
import { emit, S, canEdit } from './state.js';
import { toast } from './util.js';
import { api } from './api.js';

const DB = 'bloqueos-fotos', ST = 'fotos';
let db = null;
const cache = new Map(); // pid -> [{key, url, at}]

function open() {
  return new Promise(res => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'key', autoIncrement: true }).createIndex('pid', 'pid');
      r.onsuccess = () => res(r.result); r.onerror = () => res(null);
    } catch (e) { res(null); }
  });
}
const tx = (mode, f) => new Promise((res, rej) => { const t = db.transaction(ST, mode); const r = f(t.objectStore(ST)); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); });

async function shrink(file, max = 1600, q = 0.82) {
  const img = await createImageBitmap(file);
  const r = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', q));
}

const server = () => S.mode === 'server';

export const Photos = {
  canAdd() { return server() && canEdit(); },
  async init() {
    if (server()) return;
    db = await open();
    if (!db) return;
    try {
      const all = await new Promise((res, rej) => { const t = db.transaction(ST).objectStore(ST).getAll(); t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error); });
      all.sort((a, b) => a.at - b.at).forEach(r => this._put(r));
      new Set(all.map(r => r.pid)).forEach(pid => emit('photos', pid));
    } catch (e) { db = null; }
  },
  _put(r) { const a = cache.get(r.pid) || []; a.push({ key: r.key, url: URL.createObjectURL(r.blob), at: r.at }); cache.set(r.pid, a); },
  list(pid) { return server() ? (S.photos[pid] || []) : (cache.get(pid) || []); },
  count(pid) { return this.list(pid).length; },
  async add(pid, files) {
    const room = S.maxPhotos - this.count(pid);
    if (room <= 0) { toast(`Máximo ${S.maxPhotos} fotos por punto`); return; }
    if (files.length > room) { toast(`Solo caben ${room} foto${room > 1 ? 's' : ''} más; se subirán las primeras`); files = files.slice(0, room); }
    if (server()) {
      let n = 0; toast('Subiendo fotos…');
      for (const f of files) {
        try { const blob = await shrink(f, 1400, 0.72); const fd = new FormData(); fd.append('file', new File([blob], 'foto.jpg', { type: 'image/jpeg' })); await api(`features/${pid}/photos`, { method: 'POST', form: fd }); n++; }
        catch (e) { toast(e.message || 'No se pudo subir una foto'); }
      }
      if (n) { await this.reload?.(); emit('photos', pid); toast(n === 1 ? 'Foto añadida' : `${n} fotos añadidas`); this.after?.(); }
      return;
    }
    let n = 0;
    for (const f of files) {
      try {
        const blob = await shrink(f); const rec = { pid, blob, at: Date.now() };
        if (db) rec.key = await tx('readwrite', s => s.add(rec)); else rec.key = 'm' + Date.now() + n;
        this._put(rec); n++;
      } catch (e) { toast('No se pudo guardar una foto'); }
    }
    if (n) { emit('photos', pid); toast(n === 1 ? 'Foto añadida' : `${n} fotos añadidas`); }
  },
  async del(pid, j) {
    if (server()) { const x = (S.photos[pid] || [])[j]; if (!x) return; try { await api(`photos/${x.id}`, { method: 'DELETE' }); await this.reload?.(); emit('photos', pid); toast('Foto quitada'); } catch (e) { toast(e.message); } return; }
    const a = cache.get(pid); if (!a || !a[j]) return;
    const [x] = a.splice(j, 1); URL.revokeObjectURL(x.url);
    if (db && typeof x.key === 'number') await tx('readwrite', s => s.delete(x.key)).catch(() => {});
    emit('photos', pid);
  }
};

export function wirePhotos() {
  document.addEventListener('change', e => {
    const inp = e.target.closest('input[type=file][data-pid]'); if (!inp) return;
    Photos.add(inp.dataset.pid, [...inp.files]); inp.value = '';
  });
  const LB = document.getElementById('lb'); let cur = null;
  const show = (pid, j) => {
    const a = Photos.list(pid); if (!a[j]) { LB.hidden = true; return; }
    cur = { pid, j }; LB.querySelector('img').src = a[j].url;
    const p = S.feats.find(x => x.id === pid);
    LB.querySelector('.cap').textContent = `${p ? p.titulo + ' · ' : ''}foto ${j + 1} de ${a.length} · ${new Date(typeof a[j].at === 'string' ? a[j].at.replace(' ', 'T') + 'Z' : a[j].at).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}`;
    LB.querySelector('.del').hidden = !Photos.canAdd(); LB.hidden = false; LB.querySelector('.x').focus();
  };
  document.addEventListener('click', async e => {
    const t = e.target.closest('.th[data-pid]'); if (t) { show(t.dataset.pid, +t.dataset.j); return; }
    if (LB.hidden) return;
    if (e.target === LB || e.target.closest('.x')) { LB.hidden = true; return; }
    const a = cur && Photos.list(cur.pid);
    if (e.target.closest('.nx')) show(cur.pid, (cur.j + 1) % a.length);
    if (e.target.closest('.pv')) show(cur.pid, (cur.j - 1 + a.length) % a.length);
    const d = e.target.closest('.del');
    if (d) {
      if (d.dataset.arm !== '1') { d.dataset.arm = '1'; d.textContent = '¿Eliminar? Confirmar'; setTimeout(() => { d.dataset.arm = ''; d.textContent = 'Eliminar'; }, 3000); return; }
      d.dataset.arm = ''; d.textContent = 'Eliminar'; await Photos.del(cur.pid, cur.j); LB.hidden = true;
    }
  });
  document.addEventListener('keydown', e => {
    if (LB.hidden) return;
    if (e.key === 'Escape') LB.hidden = true;
    if (e.key === 'ArrowRight') LB.querySelector('.nx').click();
    if (e.key === 'ArrowLeft') LB.querySelector('.pv').click();
  });
}
