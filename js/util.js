export const ESTADOS = {
  interrumpido: { c: '#e5383b', bg: '#fde8e8', l: 'Tránsito interrumpido', k: 'Interrumpido', kp: 'Cortado', rank: 0 },
  restringido:  { c: '#f08a00', bg: '#fff1dc', l: 'Interrumpido con treguas', k: 'Con treguas', kp: 'Tregua', rank: 1 },
  latente:      { c: '#d9a400', bg: '#fff7d6', l: 'Riesgo latente', k: 'Latente', kp: 'Latente', rank: 2 },
  programado:   { c: '#2563eb', bg: '#e4edff', l: 'Anunciado o programado', k: 'Programado', kp: 'Anuncio', rank: 3 },
  normal:       { c: '#16a34a', bg: '#e3f6ea', l: 'Tránsito normal / liberado', k: 'Normal', kp: 'Normal', rank: 4 }
};
export const ORDER = ['interrumpido', 'restringido', 'latente', 'programado', 'normal'];
export const TIPOS = { bloqueo: 'Bloqueo de vía', concentracion: 'Concentración / manifestantes', huelga: 'Huelga o paro', policia: 'Presencia policial', accidente: 'Accidente', derrumbe: 'Derrumbe o huaico', anuncio: 'Anuncio / convocatoria', otro: 'Otro' };
export const KINDS = { punto: 'Punto', tramo: 'Tramo afectado', zona: 'Zona', alterna: 'Ruta alterna' };
export const REGIONES = { amazonas: 'Amazonas', ancash: 'Áncash', apurimac: 'Apurímac', arequipa: 'Arequipa', ayacucho: 'Ayacucho', cajamarca: 'Cajamarca', callao: 'Callao', cusco: 'Cusco', huancavelica: 'Huancavelica', huanuco: 'Huánuco', ica: 'Ica', junin: 'Junín', 'la libertad': 'La Libertad', lambayeque: 'Lambayeque', lima: 'Lima', loreto: 'Loreto', 'madre de dios': 'Madre de Dios', moquegua: 'Moquegua', pasco: 'Pasco', piura: 'Piura', puno: 'Puno', 'san martin': 'San Martín', tacna: 'Tacna', tumbes: 'Tumbes', ucayali: 'Ucayali' };

export const GLYPH = {
  bloqueo: '<path d="M3 9h18v5H3z"/><path d="M7 9l-3 5M13 9l-3 5M19 9l-3 5"/><path d="M6 14v6M18 14v6"/>',
  concentracion: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3 3 0 0 1 0 6M18 14c2 .8 3 3 3 6"/>',
  anuncio: '<rect x="4" y="5.5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3.5v4M16 3.5v4"/>',
  mina: '<path d="M3 20h18"/><path d="M5 20v-9l5-3v12"/><path d="M10 12l9-3v11"/>',
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c.3 2 2.5 4.2 4.5 4.5l1-1.2 2 .8c-.2 1.2-1.2 2-2.4 1.9C10.8 15.2 8.8 13.2 8.5 10.9c-.1-1.2.7-2.2 1.9-2.4l.8 2z"/>',
  huelga: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  policia: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M9.5 12l2 2 3.5-4"/>',
  accidente: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
  derrumbe: '<path d="M3 20l6-9 4 5 3-3 5 7z"/><circle cx="16" cy="6" r="1.6"/><circle cx="19" cy="9.5" r="1.1"/>',
  otro: '<circle cx="12" cy="12" r="8"/><path d="M12 8v5M12 16h.01"/>',
  tramo: '<path d="M4 19c4-1 3-7 8-8s5-6 8-7"/><circle cx="4" cy="19" r="1.6"/><circle cx="20" cy="4" r="1.6"/>',
  zona: '<path d="M5 7l7-4 7 5-2 10-9 2-4-7z"/>',
  alterna: '<path d="M4 19c4-1 3-7 8-8s5-6 8-7" stroke-dasharray="3 3"/><path d="M17 3l3 1-1 3"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  hist: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 8v4l3 2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.9 3.1-7 7-7s7 3.1 7 7"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M19 13.5c1.8 1 3 3.2 3 6.5"/>',
  logout: '<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
  event: '<path d="M4 5h16v14H4z"/><path d="M4 9h16M9 13h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pin: '<path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  town: '<path d="M4 20V10l5-4 5 4v10"/><path d="M14 20v-7h6v7"/>'
};
export const svg = (k, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${GLYPH[k]}</svg>`;

export const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
export function parseT(t) { if (!t) return new Date(0); const [d, h] = String(t).replace(' ', 'T').split('T'); const [y, m, dd] = d.split('-').map(Number); const [hh, mm] = (h || '00:00').split(':').map(Number); return new Date(y, m - 1, dd, hh, mm); }
export function fmtT(t, withDay = true) {
  if (!t) return '';
  const d = typeof t === 'string' ? parseT(t) : t;
  let h = d.getHours(), m = String(d.getMinutes()).padStart(2, '0');
  const ap = h < 12 ? 'a. m.' : 'p. m.'; h = h % 12 || 12;
  return (withDay ? `${d.getDate()} ${MES[d.getMonth()]} · ` : '') + `${h}:${m} ${ap}`;
}
export function ago(t, now) {
  const mins = Math.round((now - parseT(t)) / 60000);
  if (mins < 0) return 'programado';
  if (mins < 60) return `hace ${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.floor(h / 24)} d`;
}

export function nowLocal() { const d = new Date(); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; }

export function toast(t) {
  const e = document.getElementById('toast');
  e.textContent = t; e.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3200);
}
