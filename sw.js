/* Tournoi Pro — service worker : coquille hors ligne + notifications push */
const C = 'tp-shell-v10';
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(r).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(C).then((c) => c.put(r, cp)); } return res; }).catch(() => caches.match(r, { ignoreSearch: true })));
});
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let m = { title: 'Tournoi', body: 'Nouveau résultat', url: '/' };
    try {
      const sub = await self.registration.pushManager.getSubscription();
      if (sub) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sub.endpoint));
        const h = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
        const r = await fetch('/api/push/pending?e=' + h, { cache: 'no-store' }); m = await r.json();
      }
    } catch (er) { /* */ }
    await self.registration.showNotification(m.title, { body: m.body, icon: '/icon/192.png', badge: '/icon/192.png', data: { url: m.url }, tag: 'tp-' + Date.now(), renotify: true, vibrate: [300, 120, 300, 120, 300], requireInteraction: /Préparez/i.test(m.title || '') });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((l) => { for (const c of l) if (c.url.includes(url) && 'focus' in c) return c.focus(); return self.clients.openWindow(url); }));
});
