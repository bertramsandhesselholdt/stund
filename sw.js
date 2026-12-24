// Nettet først, så nye versioner slår igennem med det samme. Kopien bruges kun uden net.
const CACHE = 'jarvis-13';
const FILES = ['./', 'index.html', 'style.css', 'js/core.js', 'js/config.js', 'js/sync.js', 'js/graph.js', 'js/orb.js', 'js/shop.js', 'js/brikker.js', 'js/skak.js', 'js/feel.js', 'js/app.js', 'data/skak.json', 'data/foersterapport.json', 'logo.svg', 'icon.svg', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
});

self.addEventListener('activate', e => {
  // Kun appens egne gamle kopier: andre sider på samme github.io-adresse deler lageret
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => /^(jarvis|stund|medvind)-/.test(k) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok && !url.search) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)));
        }
        return res;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(e.request, { ignoreSearch: true });
        return hit || (e.request.mode === 'navigate' && await cache.match('./')) || Response.error();
      })
  );
});
