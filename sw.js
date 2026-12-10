// Service worker: permite instalar la app y abrirla sin señal con la última versión vista.
const V = 'monitor-v3';
const SHELL = ['./', 'index.html', 'css/tokens.css', 'css/layout.css', 'css/sidebar.css', 'css/map.css', 'css/popup.css', 'css/overlays.css', 'css/responsive.css',
  'css/editor.css', 'js/config.js', 'js/main.js', 'js/api.js', 'js/editor.js', 'js/measure.js', 'js/state.js', 'js/util.js', 'js/map.js', 'js/markers.js', 'js/sidebar.js', 'js/feed.js', 'js/timeline.js', 'js/photos.js',
  'assets/logo.svg', 'assets/favicon.svg', 'data/departamentos.json', 'data/capitales.json', 'data/minas.json'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// Red primero para todo: así cada cambio que subas a GitHub se ve al instante; la copia guardada solo se usa sin señal.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
