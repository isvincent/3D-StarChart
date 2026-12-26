// 離線快取。更新網站內容後，請把 VERSION 加一，使用者才會拿到新檔案。
const VERSION = 'planisphere-v2';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/main.js', 'js/astro.js', 'js/planisphere.js', 'js/sky.js', 'js/world.js', 'js/people.js', 'js/exhibits.js', 'js/extras.js', 'js/screens.js', 'js/content.js', 'js/audio.js', 'js/tour.js',
  'data/sky.json', 'data/land.json', 'assets/milkyway.jpg', 'fonts/kai-star.woff2', 'fonts/sans-star.woff2',
  'vendor/three.bundle.min.js', 'vendor/gsap.min.js', 'vendor/astronomy.min.js', 'vendor/rapier.js', 'vendor/Tone.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('planisphere-') && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).catch(err => {
    if (e.request.mode === 'navigate') return caches.match('index.html');
    throw err;
  })));
});
