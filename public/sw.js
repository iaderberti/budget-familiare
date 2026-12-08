// Tiene disponibile l'app senza rete (solo i file dell'app: i dati passano sempre da Supabase)
const C = 'budget-v1'
const INDICE = self.registration.scope + '__indice'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== C) await caches.delete(k)
  await self.clients.claim()
})()))
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== location.origin) return
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then((x) => { const c = x.clone(); caches.open(C).then((k) => k.put(INDICE, c)); return x }).catch(() => caches.match(INDICE)))
    return
  }
  e.respondWith(caches.match(r).then((m) => m || fetch(r).then((x) => { const c = x.clone(); caches.open(C).then((k) => k.put(r, c)); return x })))
})
