/* ש.ז האחים זוהיר פרוייקטים – Service Worker למהירות פתיחה מיידית (Stale-While-Revalidate)
   שומר במכשיר את דפי הכלים, העיצוב, האייקונים, הגופנים וספריות ה-PDF (jsPDF/html2canvas/pdf-lib).
   אף פעם לא שומר תשובות API פרטיות (script.google.com). */
const CACHE = 'zs-tools-shell-v3';
const CDN_HOSTS = [
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'cdnjs.cloudflare.com',
  'unpkg.com',
  'cdn.jsdelivr.net',
  'zsibling.com'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // NEVER cache Apps Script API or private blobs
  if (url.hostname.includes('script.google.com') || url.hostname.includes('googleusercontent.com') || url.pathname.includes('/_blob/')) {
    return;
  }
  const sameOrigin = url.origin === self.location.origin;
  const isCdn = CDN_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith('.' + h));
  if (!sameOrigin && !isCdn) return;

  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      const networkFetch = fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          cache.put(req, res.clone()).catch(() => {});
        }
        return res;
      }).catch(() => cached);
      return cached || networkFetch;
    })
  );
});
