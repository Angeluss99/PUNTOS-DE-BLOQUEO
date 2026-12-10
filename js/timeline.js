import { S, emit, on } from './state.js';
import { fmtT } from './util.js';

let t0, t1, timer = null;
const $ = id => document.getElementById(id);
const STEP = 60; // minutos por paso

export function initTimeline() {
  setup();
  on('data', () => { if (S.time) toggle(false); setup(); });
  $('mTime').addEventListener('click', () => { if (S.feats.length < 2) return; toggle(!S.time); });
  $('tlClose').addEventListener('click', () => toggle(false));
  $('tlRange').addEventListener('input', () => set(+$('tlRange').value));
  $('tlPlay').addEventListener('click', () => timer ? stop() : play());
}

function setup() {
  const ts = S.feats.map(p => p._t.getTime()).filter(t => t > 0);
  if (!ts.length) { $('spark').innerHTML = ''; return; }
  t0 = Math.min(...ts) - 3600e3; t1 = Math.max(...ts);
  const steps = Math.max(1, Math.ceil((t1 - t0) / (STEP * 60e3)));
  const r = $('tlRange'); r.max = steps; r.value = steps;
  // mini histograma
  const bins = 28, h = new Array(bins).fill(0);
  ts.forEach(t => h[Math.min(bins - 1, Math.floor((t - t0) / (t1 - t0 + 1) * bins))]++);
  const mx = Math.max(...h);
  $('tlHist').innerHTML = h.map(v => `<i style="height:${v ? 20 + v / mx * 80 : 6}%"></i>`).join('');
  $('spark').innerHTML = h.filter((_, i) => i % 3 === 0).map(v => `<i style="height:${v ? 25 + v / mx * 75 : 12}%"></i>`).join('');
}

function toggle(on) {
  $('timeline').hidden = !on; $('mTime').setAttribute('aria-pressed', on);
  if (on) { set(0); play(); } else { stop(); S.time = null; emit('filters'); }
}
function set(i) {
  const r = $('tlRange'); r.value = i;
  S.time = new Date(Math.min(t1, t0 + i * STEP * 60e3));
  const n = S.feats.filter(p => p._t <= S.time).length;
  $('tlNow').textContent = fmtT(S.time);
  $('tlCount').textContent = `${n} de ${S.feats.length} elementos`;
  const bins = $('tlHist').children, f = i / r.max;
  [...bins].forEach((b, k) => b.classList.toggle('on', k / bins.length <= f));
  emit('filters');
}
function play() {
  const r = $('tlRange'); if (+r.value >= +r.max) set(0);
  $('tlPlay').innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'; $('tlPlay').setAttribute('aria-label', 'Pausar');
  timer = setInterval(() => { const v = +r.value + 1; if (v > +r.max) { stop(); return; } set(v); }, 280);
}
function stop() {
  clearInterval(timer); timer = null;
  $('tlPlay').innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'; $('tlPlay').setAttribute('aria-label', 'Reproducir');
}
