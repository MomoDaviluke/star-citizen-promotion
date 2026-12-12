// Workbox's precache cleanup does not delete retired runtime caches.
self.addEventListener('activate', event => {
  event.waitUntil(self.caches.delete('api-cache'))
})
