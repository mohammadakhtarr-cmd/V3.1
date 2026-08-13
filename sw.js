/* باشگاه من - Service Worker v3
   استراتژی: کش‌کردن تکی هر فایل (اگر یکی خراب بود بقیه نصب شوند) +
   Navigation: Network-first با Fallback آفلاین +
   دارایی‌ها: Cache-first + به‌روزرسانی در پس‌زمینه +
   پشتیبانی Background Sync برای همگام‌سازی */
const CACHE_NAME = 'gym-app-v3';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './chart.umd.min.js',
  './html2canvas.min.js',
  './jspdf.umd.min.js',
  './Vazirmatn-var.woff2',
  './MaterialIconsRound.otf'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      /* همه را جداگانه کش کن؛ خراب بودن یکی، نصب بقیه را خراب نمی‌کند */
      return Promise.allSettled(
        CORE_ASSETS.map(url => cache.add(url).catch(err => console.warn('cache miss', url, err)))
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; /* درخواست خارجی را دست نزن */

  if (req.mode === 'navigate') {
    /* صفحات: اول شبکه، اگر آفلاین بود نسخه کش‌شده */
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(c => c.put('./index.html', copy));
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  /* دارایی‌ها: کش اول، بعد شبکه و به‌روزرسانی کش */
  e.respondWith(
    caches.match(req).then(cached => {
      const network = fetch(req).then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});

/* Background Sync: وقتی مرورگر پشتیبانی کند، به صفحه پیام می‌دهد */
self.addEventListener('sync', e => {
  if (e.tag === 'gym-sync') {
    e.waitUntil(
      self.clients.matchAll({ includeUncontrolled: true, type: 'window' })
        .then(clients => clients.forEach(c => c.postMessage({ type: 'do-sync' })))
    );
  }
});

/* به‌روزرسانی سریع: وقتی نسخه جدید SW فعال شد، صفحه را رفرش کن */
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
