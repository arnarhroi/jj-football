// Offline support. The game's own files come from the network whenever there is one, so a page can
// never mix files from two releases; the cached copy is only used when the network fails.
const CACHE = 'jjf-v8';
// recorded commentary never changes under the same file name, so it keeps its own cache
const VOICE = 'jjf-voice-v1';
const ASSETS = [
  './', 'index.html', 'css/style.css', 'manifest.webmanifest',
  'js/main.js', 'js/storage.js', 'js/teamscreen.js', 'js/game.js', 'js/world.js', 'js/render.js', 'js/audio.js', 'js/modes.js',
  'js/match/teams.js', 'js/match/engine.js', 'js/match/render.js', 'js/match/mode.js', 'js/match/competitions.js', 'js/match/render3d.js', 'js/match/models3d.js', 'js/match/cutscene.js', 'js/match/commentary.js', 'js/match/lines.js', 'js/match/looks.js', 'js/match/controls.js', 'js/vendor/three.module.min.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  // 'reload' goes past the browser's own HTTP cache, which may still hold the previous release
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const old = keys.filter((k) => k !== CACHE && k !== VOICE);
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
    // an open page may be running a mix of releases: load it again, once
    if (old.length) {
      for (const w of await self.clients.matchAll({ type: 'window' })) w.navigate(w.url).catch(() => {});
    }
  })());
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (/\/voice\/\w+\.mp3$/.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VOICE).then((c) => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  e.respondWith((async () => {
    try {
      // 'no-cache' asks the server whether the file changed (cheap when it hasn't)
      const res = await fetch(e.request.url, { cache: 'no-cache' });
      const cache = await caches.open(CACHE);
      if (res.ok) { e.waitUntil(cache.put(e.request, res.clone())); return res; }
      return (await cache.match(e.request)) || res;
    } catch (err) {
      const hit = await caches.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
