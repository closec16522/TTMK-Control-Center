/**
 * TTMK Control Center — Root Service Worker (Zero-Reinstall OTA Bundle Updater)
 * Supports SKIP_WAITING message for 1-click live bundle hot-reload
 */
const CACHE_NAME = 'ttmk-control-center-v2.5.1';
const CORE_SHELL = [
  './',
  './index.html',
  './erp_driver_app_control.js',
  './ttmk-telemetry-pr.js',
  './ttmk-rbac-updater.js',
  './enterprise_fleet_ops.js',
  './thai_desk_calendar.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_SHELL).catch(() => {}))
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

  // Never cache version.json, GAS endpoints, or Google Sheets calls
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
      .then((res) => {
        if (res && res.status === 200 && url.origin === self.location.origin) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
