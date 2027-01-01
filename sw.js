// La app se abre desde la copia guardada en el móvil; cada versión nueva se descarga entera por detrás.
// Al publicar cambios: subir el número aquí, en index.html (?v= y «Versión») y en VERSION de app.js
const V = 15, C = 'menus-v' + V;
const APP = ['./', ...['supabase','generador','menu','diario','compra','copia','app'].map(f => `${f}.js?v=${V}`),
  'manifest.webmanifest', 'icon.png', 'figtree-400.woff2', 'figtree-600.woff2', 'figtree-700.woff2', 'bricolage-800.woff2'];
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(c => c.addAll(APP.map(u => new Request(u, {cache: 'reload'})))));
});
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('menus-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const clave = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(C).then(c => c.match(clave)).then(r => r || fetch(e.request)));
});
