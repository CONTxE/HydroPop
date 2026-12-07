const CACHE_NAME = 'hydropop-v33';
const FONT_CACHE_NAME = 'hydropop-fonts-v1';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './translations.js',
  './src/i18n.js',
  './src/drinks.js',
  './src/storage.js',
  './src/state.js',
  './src/syncMerge.js',
  './src/supabaseClient.js',
  './src/cloudSync.js',
  './src/push.js',
  './src/audio.js',
  './src/mascots.js',
  './src/physics.js',
  './src/app.js',
  './src/utils/format.js',
  './src/ui/toast.js',
  './src/ui/drinkIcons.js',
  './src/ui/modals.js',
  './src/views/onboarding.js',
  './src/views/today.js',
  './src/views/history.js',
  './src/views/settings.js',
  './icons/icon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/badge-96.png',
  './icons/shortcut-250-96.png',
  './icons/shortcut-250-192.png',
  './icons/shortcut-500-96.png',
  './icons/shortcut-500-192.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.addAll(APP_SHELL_ASSETS.map((asset) => new Request(asset, { cache: 'reload' })))
      )
      .catch((err) => {
        console.error('[HydroPop SW] Precache APP_SHELL_ASSETS fallito:', err);
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const keep = new Set([CACHE_NAME, FONT_CACHE_NAME]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function isStaticIconRequest(pathname) {
  return pathname.includes('/icons/') || /\.(png|svg|ico|webp)$/i.test(pathname);
}

function isGoogleFontsOrigin(origin) {
  return origin === 'https://fonts.googleapis.com' || origin === 'https://fonts.gstatic.com';
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Google Fonts & Material Symbols: cache-first with background refresh for reliable offline icons/fonts
  if (isGoogleFontsOrigin(url.origin)) {
    event.respondWith(
      caches.open(FONT_CACHE_NAME).then((cache) =>
        cache.match(event.request).then((cached) => {
          const networkFetch = fetch(event.request)
            .then((response) => {
              if (response && (response.ok || response.type === 'opaque')) {
                cache.put(event.request, response.clone());
              }
              return response;
            })
            .catch(() => cached);
          return cached || networkFetch;
        })
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Icons: cache-first with background refresh
  if (isStaticIconRequest(url.pathname)) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  // HTML, JS, CSS, manifest: stale-while-revalidate for instant launch + background updates
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(event.request).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              cache.put(event.request, response.clone());
            }
            return response;
          })
          .catch(async () => {
            if (cached) return cached;
            if (event.request.mode === 'navigate') {
              const fallback = await cache.match('./index.html');
              if (fallback) return fallback;
            }
            return new Response('Offline', { status: 503, statusText: 'Offline' });
          });
        return cached || networkFetch;
      })
    )
  );
});

// ---------- Web Push ----------

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }
  const title = payload.title || 'HydroPop';
  const options = {
    body: payload.body || '',
    icon: './icons/icon-192.png',
    badge: './icons/badge-96.png',
    tag: payload.tag || 'hydration-reminder',
    renotify: true,
    vibrate: [200, 100, 200],
    data: { url: payload.url || './' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  let target = self.registration.scope;
  try {
    const candidate = new URL(event.notification.data?.url || './', self.registration.scope);
    if (
      candidate.origin === self.location.origin &&
      (candidate.protocol === 'https:' || candidate.protocol === 'http:')
    ) {
      target = candidate.href;
    }
  } catch {
    target = self.registration.scope;
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});

// Il browser può ruotare l'iscrizione: la rinnoviamo con la stessa chiave.
// La riga su Supabase viene aggiornata alla prossima apertura dell'app (refreshPushSubscription).
self.addEventListener('pushsubscriptionchange', (event) => {
  const options = event.oldSubscription?.options;
  if (!options?.applicationServerKey) return;
  event.waitUntil(
    self.registration.pushManager
      .subscribe({ userVisibleOnly: true, applicationServerKey: options.applicationServerKey })
      .catch(() => {})
  );
});
