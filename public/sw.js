const version = 'krikbuzz-layout-v16'
const files = [
  '/',
  '/boot.js',
  '/app.js',
  '/views.js',
  '/icons.js',
  '/jersey.js',
  '/score.mjs',
  '/styles.css',
  '/manifest.webmanifest',
  '/k.svg',
  '/assets/k192.png',
  '/assets/k512.png',
  '/assets/helmets.webp',
  '/assets/helmet-india-160.avif',
  '/assets/helmet-india-280.avif',
  '/assets/helmet-india-400.avif',
  '/assets/helmet-india-640.avif',
  '/assets/helmet-india-991.avif',
  '/assets/helmet-india-160.webp',
  '/assets/helmet-india-280.webp',
  '/assets/helmet-india-400.webp',
  '/assets/helmet-india-640.webp',
  '/assets/helmet-india-991.webp',
  '/assets/helmet-aus-160.avif',
  '/assets/helmet-aus-280.avif',
  '/assets/helmet-aus-400.avif',
  '/assets/helmet-aus-640.avif',
  '/assets/helmet-aus-991.avif',
  '/assets/helmet-aus-160.webp',
  '/assets/helmet-aus-280.webp',
  '/assets/helmet-aus-400.webp',
  '/assets/helmet-aus-640.webp',
  '/assets/helmet-aus-991.webp',
  '/assets/gear.webp',
  '/fonts/inter-latin-400-normal.woff2',
  '/fonts/inter-latin-500-normal.woff2',
  '/fonts/inter-latin-600-normal.woff2',
  '/fonts/inter-latin-700-normal.woff2',
]
self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((c) => c.addAll(files))
      .then(() => self.skipWaiting()),
  ),
)
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith('krikbuzz-') && k !== version) await caches.delete(k)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/')))
    return
  }
  if (!files.includes(u.pathname)) return
  if (/^\/(fonts|assets|avatars)\//.test(u.pathname)) {
    e.respondWith(caches.match(e.request).then((cached) => cached || fetch(e.request)))
    return
  }
  e.respondWith(
    (async () => {
      const cache = await caches.open(version)
      try {
        const res = await fetch(e.request)
        if (res.ok) await cache.put(e.request, res.clone())
        return res
      } catch {
        return cache.match(e.request)
      }
    })(),
  )
})
self.addEventListener('push', (e) => {
  const d = e.data?.json()
  if (d)
    e.waitUntil(
      self.registration.showNotification(d.title, {
        body: d.body,
        icon: '/assets/k192.png',
        tag: 'wicket-' + d.seq,
      }),
    )
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    clients.matchAll({ type: 'window' }).then((rows) => rows[0]?.focus() || clients.openWindow('/')),
  )
})
