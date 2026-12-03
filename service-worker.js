const CACHE_NAME = 'farypin-store-v2.43';
const STATIC_ASSETS = [
    './',
    './index.html',
    './manifest.json',
    './logo.png',
    './logo-farypin.png',
    './assets/img/icon-192.png',
    './assets/img/placeholder.svg',
    './assets/css/style.css',
    './assets/css/mobile.css',
    './assets/js/config.js',
    './assets/js/api.js',
    './assets/js/pdf.js',
    './assets/js/features.js',
    './assets/js/store.js',
    './assets/js/cart.js',
    './assets/js/admin.js',
    './assets/js/invkwt.js',
    './assets/js/app.js'
];

// Tahap 1: Install & Precache aset statis utama
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(STATIC_ASSETS))
            .catch(err => console.warn('[SW] Precache sebagian dilewati:', err))
    );
    self.skipWaiting();
});

// Tahap 2: Bersihkan cache versi lama saat aktivasi
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(cacheNames =>
            Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                    return null;
                })
            )
        )
    );
    self.clients.claim();
});

// Tahap 3: Network-First aman (hanya GET & HTTP/HTTPS, mengecualikan API GAS)
self.addEventListener('fetch', event => {
    const req = event.request;

    // Abaikan metode selain GET (POST/PUT/DELETE tidak boleh masuk Cache API)
    if (req.method !== 'GET') return;

    let url;
    try {
        url = new URL(req.url);
    } catch (e) {
        return;
    }

    // Abaikan skema non-HTTP(S) seperti chrome-extension://
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

    // Abaikan endpoint dinamis Google Apps Script
    if (url.hostname.includes('script.google.com') || url.hostname.includes('script.googleusercontent.com')) {
        return;
    }

    event.respondWith(
        fetch(req)
            .then(response => {
                // Hanya simpan ke cache jika respons valid (HTTP 200 & tipe basic/cors)
                if (response && response.ok && (response.type === 'basic' || response.type === 'cors')) {
                    const copy = response.clone();
                    caches.open(CACHE_NAME)
                        .then(cache => cache.put(req, copy))
                        .catch(() => {});
                }
                return response;
            })
            .catch(async () => {
                const cached = await caches.match(req);
                if (cached) return cached;

                // Fallback ke index.html untuk navigasi halaman saat offline
                if (req.mode === 'navigate') {
                    const fallback = await caches.match('./index.html');
                    if (fallback) return fallback;
                }

                return new Response('Anda sedang offline dan resource belum tersimpan di cache.', {
                    status: 503,
                    statusText: 'Service Unavailable',
                    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                });
            })
    );
});
