// Only shows a "no connection" page. Clinic and patient pages are never stored on the device.
const CACHE = 'offline-1';
addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.add('/offline.html')).then(() => skipWaiting())));
addEventListener('activate', (e) => e.waitUntil(clients.claim()));
addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')));
});
