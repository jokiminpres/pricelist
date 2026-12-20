const CACHE_NAME = 'minpres-pwa-v3';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

// Install: cache aset inti satu per satu agar satu aset opsional yang gagal
// tidak menggagalkan instalasi service worker.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    for (const asset of APP_SHELL) {
      try {
        const response = await fetch(asset, { cache: 'reload' });
        if (response.ok) {
          await cache.put(asset, response);
        }
      } catch (error) {
        console.warn('Tidak dapat menyimpan cache:', asset, error);
      }
    }

    await self.skipWaiting();
  })());
});

// Activate: hapus cache Minpres versi lama, lalu kendalikan halaman.
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter((key) => key.startsWith('minpres-pwa-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    );

    await self.clients.claim();
  })());
});

// Fetch: strategi network-first untuk navigasi agar konten terbaru dipakai;
// aset same-origin lainnya menggunakan cache-first.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);

        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put('./index.html', response.clone());
        }

        return response;
      } catch (error) {
        return (await caches.match('./index.html')) || Response.error();
      }
    })());

    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;

    const response = await fetch(request);

    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }

    return response;
  })());
});

// Klik notifikasi invoice: arahkan pelanggan ke invoice yang sesuai.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const notificationUrl =
    event.notification.data && event.notification.data.url
      ? event.notification.data.url
      : './#progres';

  const targetUrl = new URL(notificationUrl, self.registration.scope).href;

  event.waitUntil((async () => {
    const windowClients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });

    for (const client of windowClients) {
      if ('focus' in client) {
        if ('navigate' in client) {
          await client.navigate(targetUrl);
        }
        return client.focus();
      }
    }

    if (self.clients.openWindow) {
      return self.clients.openWindow(targetUrl);
    }
  })());
});
