/* Vigil Web Push Service Worker */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Vigil',
    body: 'You have a new update.',
    url: '/',
    tag: 'vigil-update',
    level: 'info',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        ...payload,
        ...(parsed && typeof parsed === 'object' ? parsed : {}),
      };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: String(payload.body || ''),
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: String(payload.tag || 'vigil-update'),
    renotify: true,
    requireInteraction: payload.level === 'action' || payload.level === 'error',
    data: {
      url: typeof payload.url === 'string' ? payload.url : '/',
      opportunityId: typeof payload.opportunityId === 'string' ? payload.opportunityId : '',
    },
  };

  event.waitUntil(
    self.registration.showNotification(String(payload.title || 'Vigil'), options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = typeof data.url === 'string' && data.url ? data.url : '/';
  let opportunityId = typeof data.opportunityId === 'string' ? data.opportunityId : '';
  if (!opportunityId) {
    try {
      const parsed = new URL(targetUrl, self.location.origin);
      opportunityId = parsed.searchParams.get('open') || '';
    } catch {
      opportunityId = '';
    }
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          if (opportunityId && typeof client.postMessage === 'function') {
            client.postMessage({
              type: 'VIGIL_OPEN_OPPORTUNITY',
              opportunityId,
              url: targetUrl,
            });
          } else if (typeof client.navigate === 'function' && targetUrl !== '/') {
            return client.navigate(targetUrl).then(() => client.focus()).catch(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
