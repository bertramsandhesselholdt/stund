// Nettet først, så nye versioner slår igennem med det samme. Kopien bruges kun uden net.
const CACHE = 'jarvis-22';
const FILES = ['./', 'index.html', 'style.css', 'js/core.js', 'js/config.js', 'js/sync.js', 'js/graph.js', 'js/orb.js', 'js/shop.js', 'js/brikker.js', 'js/skak.js', 'js/tid.js', 'js/viden.js', 'js/ics.js', 'js/icsind.js', 'js/ude.js', 'js/tale.js', 'js/swipe.js', 'js/feel.js', 'js/app.js', 'data/skak.json', 'data/foersterapport.json', 'logo.svg', 'icon.svg', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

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
  const saved = async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await cache.match('./')) || null;
  };
  // no-cache spørger altid serveren, så nye og gamle filer ikke blandes lige efter en udgivelse
  const net = fetch(e.request, { cache: 'no-cache' })
      .then(res => {
        if (res.ok && !url.search) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)));
        }
        return res;
      });
  // Dårlig dækning: vent højst 4 sekunder, før kopien vises
  const slow = new Promise(r => setTimeout(r, 4000)).then(saved).then(hit => hit || net);
  e.respondWith(Promise.race([net, slow]).catch(async () => await saved() || Response.error()));
});
