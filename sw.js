// Service worker: keeps the app working offline. Bump VERSION on every release
// (bump.py does it) so phones notice there's something new.
const VERSION = '0.43.0';
const CACHE = 'hero-ledger-' + VERSION;
const ASSETS = [
  './', './index.html', './style.css', './app.js', './rules.js', './share.js', './qr.js', './samples.js', './report.js', './homebrew.js', './icons.js', './changes.js', './data/companions.js', './data/eidolon.js', './data/weapons.js', './data/feats.js', './data/items.js', './data/arms.js', './data/spells.js', './data/races.js', './data/classes.js', './data/archetypes.js', './data/choices.js', './data/traits.js', './manifest.webmanifest', './OGL.txt',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png',
  './fonts/cinzel.woff2', './fonts/alegreya.woff2', './fonts/fell.woff2', './fonts/marcellus.woff2', './fonts/cormorant.woff2', './fonts/uncial.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k.startsWith('hero-ledger-') && k !== CACHE).map((k) => caches.delete(k)))));
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).catch(() =>
      req.mode === 'navigate' ? caches.match('./index.html') : Response.error())),
  );
});
