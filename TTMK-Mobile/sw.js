/**
 * TTMK Mobile - Driver Edition Service Worker (PWA & Hybrid APK OTA Bundle Updater)
 * หจก. ทั่วไทยขนส่งมงคล — Supports SKIP_WAITING In-App Update without reinstalling APK
 */
const CACHE_NAME = 'ttmk-driver-mobile-v2.5.1';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/app.css',
  './js/ttmk-telemetry-pr.js',
  './js/ttmk-rbac-updater.js',
  './js/config-and-db.js',
  './js/modules-wizard.js',
  './js/reports-chat-voip.js',
  './js/driver-history-docs-ebook.js',
  './js/mobile-enterprise-addons.js',
  './js/app-main.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL).catch(() => {}))
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache version.json, Google Sheets GViz, or Google Apps Script API calls
  if (
    url.pathname.endsWith('/version.json') ||
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com') ||
    url.hostname.includes('docs.google.com')
  ) {
    return;
  }

  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && networkRes.status === 200 && url.origin === self.location.origin) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return networkRes;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
