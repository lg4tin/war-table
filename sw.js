// Offline support: cache everything on install, serve from cache first, and
// refresh the cache in the background so new versions arrive on the next launch.
const CACHE = 'wartable-v5';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/lib.js',
  'js/cordon/engine.js', 'js/cordon/ai.js', 'js/cordon/solver.js', 'js/cordon/flip.js',
  'js/cordon/tasks.js', 'js/cordon/board.js', 'js/cordon/view.js', 'js/cordon/ui.js',
  'js/cordon/puzzles.js', 'js/cordon/puzzle-data.js', 'js/cordon/tutorial.js', 'js/cordon/rules.js',
  'js/pretext/engine.js', 'js/pretext/ai.js', 'js/pretext/solver.js', 'js/pretext/tasks.js', 'js/pretext/board.js',
  'js/pretext/view.js', 'js/pretext/ui.js', 'js/pretext/puzzles.js', 'js/pretext/puzzle-data.js', 'js/pretext/tutorial.js', 'js/pretext/rules.js',
  'js/tenace/engine.js', 'js/tenace/ai.js', 'js/tenace/solver.js', 'js/tenace/tasks.js', 'js/tenace/board.js',
  'js/tenace/view.js', 'js/tenace/ui.js', 'js/tenace/puzzles.js', 'js/tenace/puzzle-data.js', 'js/tenace/tutorial.js', 'js/tenace/rules.js',
  'js/chess/engine.js', 'js/chess/ai.js', 'js/chess/solver.js', 'js/chess/tasks.js', 'js/chess/view.js',
  'js/chess/ui.js', 'js/chess/puzzles.js', 'js/chess/puzzle-data.js', 'js/chess/tutorial.js', 'js/chess/rules.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(req, { ignoreSearch: true });
    const fresh = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
    if (cached) { e.waitUntil(fresh); return cached; }
    return (await fresh) || (await cache.match('index.html')) || Response.error();
  }));
});
