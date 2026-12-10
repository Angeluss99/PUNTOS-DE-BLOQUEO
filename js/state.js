import { ORDER } from './util.js';

export const S = {
  mode: 'static',   // 'server' cuando hay base de datos en Cloudflare
  user: null,       // usuario con sesión iniciada
  setup: false,     // true si aún no existe administrador
  maxPhotos: 5,
  event: { title: '', subtitle: '' },
  viewing: null,    // id de evento archivado que se está viendo
  data: null,
  feats: [],        // todos los elementos
  points: [],       // solo puntos
  photos: {},       // fotos del servidor por id de elemento
  caps: [],
  now: new Date(),
  filters: { estado: new Set(ORDER), region: null, corredor: false },
  time: null,
  selected: null
};

const L = {};
export const on = (e, f) => (L[e] ??= []).push(f);
export const emit = (e, d) => (L[e] || []).forEach(f => f(d));
export const canEdit = () => S.mode === 'server' && !!S.user && !S.viewing;

export function visible(p) {
  const f = S.filters;
  if (!f.estado.has(p.estado)) return false;
  if (f.region && !f.region.has(p.region)) return false;
  if (f.corredor && !p.corredor) return false;
  if (S.time && p._t > S.time) return false;
  return true;
}
