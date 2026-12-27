// AnnaChakra service worker — makes the app installable and lets the shell open offline.
// Network-first for pages (always fresh), cache-first for hashed /assets/ files. API calls are never cached.
const CACHE = 'annachakra-v7'

// The sample photos and their saved results are stored at install, so "Try a sample" works with no network
self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil((async () => {
    try {
      const c = await caches.open(CACHE)
      const res = await fetch('/samples/index.json', { cache: 'no-cache' })
      if (!res.ok) return
      const list = await res.clone().json()
      await c.put('/samples/index.json', res)
      await c.addAll([...list.map(s => s.img), '/demo_farm.json', '/prediction_accuracy.json'])
    } catch {}
  })())
})
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k)
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) return   // the film streams in pieces: never keep it on the phone

  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)) }
      return res
    })))
    return
  }

  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req.mode === 'navigate' ? '/' : req, copy)) }
    return res
  }).catch(async () => (await caches.match(req.mode === 'navigate' ? '/' : req)) || Response.error()))
})

// Tapping a notification (welcome or crop alert) opens the app, or focuses it if already open.
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find(c => 'focus' in c)
    return open ? open.focus() : self.clients.openWindow('/')
  }))
})

// A daily farm alert sent while the app is closed. The push carries no text; ask the server for
// today's message (written in the farmer's language), and show it.
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let msg = {}
    try {
      const sub = await self.registration.pushManager.getSubscription()
      const r = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'msg', endpoint: sub && sub.endpoint }) })
      msg = await r.json()
    } catch {}
    if (!msg.title) msg = { title: 'AnnaChakra', body: 'Open the app to see today\'s check for your crop.' }
    await self.registration.showNotification(msg.title, { body: msg.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: 'farm-daily' })
  })())
})
