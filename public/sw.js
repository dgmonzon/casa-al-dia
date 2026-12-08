// Service worker: muestra las notificaciones push y abre la app al tocarlas.
// Los avisos llegan por Firebase Cloud Messaging como mensajes de datos: { data: { title, body, tag, url } }.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let j = {};
  try { j = e.data ? e.data.json() : {}; } catch { j = { data: { body: e.data ? e.data.text() : '' } }; }
  const d = j.data || {}, n = j.notification || {};
  e.waitUntil(self.registration.showNotification(d.title || n.title || 'Casa al día', {
    body: d.body || n.body || '',
    icon: '/icon-192.png',
    badge: '/badge-96.png',
    tag: d.tag || 'casa',
    renotify: true,
    data: { url: d.url || '/' },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin);
  url.hash = 'hoy';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    for (const w of ws) if (w.url.startsWith(self.location.origin) && 'focus' in w) return w.focus().then(f => f.navigate ? f.navigate(url.href) : f);
    return self.clients.openWindow(url.href);
  }));
});
