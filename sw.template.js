/* Dibuat saat build. Menyimpan berkas aplikasi agar bisa dibuka tanpa internet. */
const CACHE = 'jurnal-__VERSION__'
const FILES = __FILES__

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // 'reload' melewati cache HTTP, supaya versi lama tidak ikut tersimpan.
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('jurnal-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => (request.mode === 'navigate' ? cache.match('./') : cache.match(request, { ignoreVary: true })))
      .then((hit) => hit || fetch(request)),
  )
})
