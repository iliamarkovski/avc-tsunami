importScripts('https://www.gstatic.com/firebasejs/11.0.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.0.2/firebase-messaging-compat.js');

const encodedConfig = new URL(self.location.href).searchParams.get('config');
if (!encodedConfig) {
  throw new Error('Firebase configuration is missing from the messaging service worker URL.');
}

firebase.initializeApp(JSON.parse(decodeURIComponent(encodedConfig)));

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const notification = payload.data || {};
  const title = notification.title || 'AVC Tsunami';

  self.registration.showNotification(title, {
    body: notification.body || 'Добавено е ново събитие.',
    icon: '/android-chrome-192x192.png',
    data: { url: notification.url || '/' },
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const matchingClient = clients.find((client) => new URL(client.url).origin === self.location.origin);
      if (matchingClient) {
        return matchingClient
          .navigate(url)
          .then((client) => (client ? client.focus() : self.clients.openWindow(url)));
      }
      return self.clients.openWindow(url);
    })
  );
});
