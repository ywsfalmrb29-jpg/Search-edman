/* Edman v7 — service worker: تخزين هيكل الموقع عشان يفتح بسرعة ويشتغل كتطبيق */
const CACHE = 'edman-shell-v9';
const SHELL = [
  './',
  './index.html',
  './css/style.css',
  './css/plus.css',
  './css/edman-v7.css',
  './css/edman-v9.css',
  './js/app.js',
  './js/edman-plus.js',
  './js/edman-v7.js',
  './js/edman-auth.js',
  './js/edman-v9.js',
  './js/edman-public-v9.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => Promise.resolve())).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; /* المصادر الخارجية تمشي على النت مباشرة */

  const isShell = req.mode === 'navigate' || /\.(html|css|js|json|png|svg|ico)$/i.test(url.pathname);

  if (isShell) {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => { });
        return res;
      }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
    );
  }
});
