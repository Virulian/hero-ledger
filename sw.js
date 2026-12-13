// Service worker: keeps the app working offline. Bump VERSION on every release
// (bump.py does it) so phones notice there's something new.
const VERSION = '0.88.3';
const CACHE = 'hero-ledger-' + VERSION;
const ASSETS = [
  './', './index.html', './style.css', './app.js', './rules.js', './share.js', './party.js', './qr.js', './samples.js', './report.js', './homebrew.js', './icons.js', './changes.js', './data/companions.js', './data/eidolon.js', './data/pet_tables.js', './data/feat_fx.js', './data/choice_fx.js', './data/ally_fx.js', './data/weapons.js', './data/feats.js', './data/items.js', './data/arms.js', './data/spells.js', './data/races.js', './data/classes.js', './data/archetypes.js', './data/choices.js', './data/traits.js', './data/deities.js', './data/text/index.js', './data/text/uses.js', './manifest.webmanifest', './OGL.txt',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png',
  './fonts/cinzel.woff2', './fonts/alegreya.woff2', './fonts/fell.woff2', './fonts/marcellus.woff2', './fonts/cormorant.woff2', './fonts/uncial.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
});

// The rules text (data/text/<list>.js?h=<hash>) is large and only fetched when a list is opened: it is kept in its own
// cache across releases, one copy per file, and fetched again only when its hash changes.
const RULES_CACHE = 'hero-ledger-rules';
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k.startsWith('hero-ledger-') && k !== CACHE && k !== RULES_CACHE).map((k) => caches.delete(k)))));
});
async function rulesFile(req) {
  const c = await caches.open(RULES_CACHE), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    const path = new URL(req.url).pathname;
    for (const old of await c.keys()) if (new URL(old.url).pathname === path) await c.delete(old);
    await c.put(req, res.clone());
  }
  return res;
}

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (/\/data\/text\/(?!index\.js)[\w-]+\.js$/.test(new URL(req.url).pathname)) { e.respondWith(rulesFile(req)); return; }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).catch(() =>
      req.mode === 'navigate' ? caches.match('./index.html') : Response.error())),
  );
});
