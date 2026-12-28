// Red primero; sin conexión se usa la copia guardada de la app
const C = 'menus-v8';
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
const APP = ['./','index.html','generador.js?v=8','menu.js?v=8','diario.js?v=8','compra.js?v=8','app.js?v=8','manifest.webmanifest','icon.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => Promise.all([c.addAll(APP), fetch(LIB, {mode: 'no-cors'}).then(r => c.put(LIB, r))]))); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && u.href !== LIB)) return;
  e.respondWith(fetch(e.request, {cache: 'no-cache'}).then(r => { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request)));
});
