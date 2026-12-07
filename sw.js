// Spinlog service worker: makes the app installable, fast to open, and usable offline.
// Spotify API and login calls always go to the network and are never cached.
const V = 'spinlog-v1', IMG = 'spinlog-img';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== V && k !== IMG).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function trim(c, max) {
  const ks = await c.keys();
  for (let i = 0; i < ks.length - max; i++) await c.delete(ks[i]);
}

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (/(^|\.)spotify\.com$/.test(u.hostname)) return; // API + login: network only

  // the page itself: newest version when online, cached copy when offline
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => {
      if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put('index.html', c)); }
      return res;
    }).catch(() => caches.match('index.html')));
    return;
  }

  // app files, fonts and artwork: show the cached copy at once, refresh it in the background
  const own = u.origin === self.location.origin;
  if (own || /fonts\.(googleapis|gstatic)\.com$|\.scdn\.co$|\.spotifycdn\.com$/.test(u.hostname)) {
    e.respondWith(caches.open(own ? V : IMG).then(async c => {
      const hit = await c.match(r);
      const net = fetch(r).then(res => {
        if (res.ok || res.type === 'opaque') { c.put(r, res.clone()); if (!own) trim(c, 400); }
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
  }
});
