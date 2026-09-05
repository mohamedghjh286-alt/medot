// نظّم يومك — Service Worker
// مهم جدًا: الاستراتيجية هنا "الشبكة أولاً" (Network First) مش "الكاش أولاً".
// كده أي تحديث للموقع هيوصلك على طول أول ما يكون عندك إنترنت،
// والكاش بيُستخدم بس لو مفيش إنترنت خالص (وضع عدم الاتصال).
const CACHE_NAME = 'nazzim-yawmak-v8'; // غيّر الرقم ده مع أي نشر جديد يحتوي تغييرات مهمة
const SHELL_FILES = [
  './',
  './index.html',
  './setup.html',
  './dashboard.html',
  './stats.html',
  './manage.html',
  './settings.html',
  './rescue.html',
  './ranking.html',
  './style.css',
  './script.js',
  './manifest.json',
  './og-image.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_FILES))
      .catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const isSameOrigin = event.request.url.startsWith(self.location.origin);
  if (!isSameOrigin) return; // سيب طلبات الـ CDN الخارجية (خطوط، html2canvas..) للمتصفح العادي

  event.respondWith(
    fetch(event.request, { cache: 'no-store' })
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request)) // مفيش إنترنت؟ استخدم آخر نسخة محفوظة
  );
});
