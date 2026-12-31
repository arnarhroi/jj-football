// Offline support: cache-first for the app shell, refreshed in the background.
const CACHE = 'jjf-v7';
// recorded commentary never changes under the same file name, so it keeps its own cache
const VOICE = 'jjf-voice-v1';
const ASSETS = [
  './', 'index.html', 'css/style.css', 'manifest.webmanifest',
  'js/main.js', 'js/storage.js', 'js/teamscreen.js', 'js/game.js', 'js/world.js', 'js/render.js', 'js/audio.js', 'js/modes.js',
  'js/match/teams.js', 'js/match/engine.js', 'js/match/render.js', 'js/match/mode.js', 'js/match/competitions.js', 'js/match/render3d.js', 'js/match/models3d.js', 'js/match/cutscene.js', 'js/match/commentary.js', 'js/match/lines.js', 'js/match/looks.js', 'js/match/controls.js', 'js/vendor/three.module.min.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== VOICE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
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
  e.respondWith(
    caches.match(e.request).then((hit) => {
      const net = fetch(e.request).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
