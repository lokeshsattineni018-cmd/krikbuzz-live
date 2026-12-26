const version = 'krikbuzz-bobble-v11'
const files = [
  '/',
  '/app.js',
  '/views.js',
  '/icons.js',
  '/avatar.js',
  '/avatar-roster.js',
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
  '/avatars/aus-b-reed.svg',
  '/avatars/aus-j-ward.svg',
  '/avatars/ind-a-kumar.svg',
  '/avatars/ind-d-roy.svg',
  '/avatars/ind-k-iyer.svg',
  '/avatars/ind-j-lal.svg',
  '/avatars/aus-c-kent.svg',
  '/avatars/ind-s-shah.svg',
  '/avatars/aus-t-hayes.svg',
  '/avatars/aus-s-cole.svg',
  '/avatars/aus-e-lane.svg',
  '/avatars/aus-p-hill.svg',
  '/avatars/aus-n-wade.svg',
  '/avatars/ind-r-nair.svg',
  '/avatars/ind-a-verma.svg',
  '/avatars/aus-j-hart.svg',
  '/avatars/aus-a-cole.svg',
  '/avatars/aus-m-lee.svg',
  '/avatars/ind-d-rao.svg',
  '/avatars/aus-b-jones.svg',
  '/avatars/ind-s-patel.svg',
  '/avatars/ind-m-dev.svg',
  '/avatars/ind-k-shah.svg',
  '/avatars/ind-a-bose.svg',
  '/avatars/ind-rg-sharma.svg',
  '/avatars/ind-v-kohli.svg',
  '/avatars/ind-rr-pant.svg',
  '/avatars/ind-sa-yadav.svg',
  '/avatars/ind-ar-patel.svg',
  '/avatars/ind-s-dube.svg',
  '/avatars/ind-hh-pandya.svg',
  '/avatars/ind-ra-jadeja.svg',
  '/avatars/ind-kuldeep-yadav.svg',
  '/avatars/ind-arshdeep-singh.svg',
  '/avatars/ind-jj-bumrah.svg',
  '/avatars/sa-rr-hendricks.svg',
  '/avatars/sa-q-de-kock.svg',
  '/avatars/sa-ak-markram.svg',
  '/avatars/sa-t-stubbs.svg',
  '/avatars/sa-h-klaasen.svg',
  '/avatars/sa-da-miller.svg',
  '/avatars/sa-m-jansen.svg',
  '/avatars/sa-ka-maharaj.svg',
  '/avatars/sa-k-rabada.svg',
  '/avatars/sa-a-nortje.svg',
  '/avatars/sa-t-shamsi.svg',
  '/fonts/Inter_700Bold.ttf',
  '/fonts/Inter_400Regular.ttf',
  '/fonts/DMSans_700Bold.ttf',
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
