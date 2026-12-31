/* ש.ז האחים זוהיר פרוייקטים – Service Worker v4
   Network-First (עם Timeout של 3 שניות) לדפי הכלים והסקריפטים המקומיים כדי שעדכונים יגיעו מיד,
   ו-Stale-While-Revalidate עם waitUntil ל-CDN ואייקונים. לעולם לא שומר API פרטי. */
const CACHE = 'zs-tools-shell-v4';
const CDN_HOSTS = [
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'cdnjs.cloudflare.com',
  'unpkg.com',
  'cdn.jsdelivr.net',
  'zsibling.com'
];

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

function fetchWithTimeout(req, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    fetch(req).then((res) => { clearTimeout(t); resolve(res); }, (err) => { clearTimeout(t); reject(err); });
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.includes('script.google.com') || url.hostname.includes('googleusercontent.com') || url.pathname.includes('/_blob/')) {
    return;
  }
  const sameOrigin = url.origin === self.location.origin;
  const isCdn = CDN_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith('.' + h));
  if (!sameOrigin && !isCdn) return;

  const isCodeOrDoc = sameOrigin && (req.mode === 'navigate' || /\.(html|js|css|json)$/i.test(url.pathname) || url.pathname.endsWith('/'));

  if (isCodeOrDoc) {
    // Network-First with 3s timeout -> always fresh code, instant fallback offline
    e.respondWith(
      caches.open(CACHE).then(async (cache) => {
        try {
          const res = await fetchWithTimeout(req, 3000);
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
          return res;
        } catch {
          const cached = await cache.match(req);
          if (cached) return cached;
          return fetch(req);
        }
      })
    );
    return;
  }

  // SWR with waitUntil for CDN & static icons/images
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      const update = fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          return cache.put(req, res.clone()).catch(() => {}).then(() => res);
        }
        return res;
      }).catch(() => cached);
      if (cached) {
        e.waitUntil(update);
        return cached;
      }
      return update;
    })
  );
});
