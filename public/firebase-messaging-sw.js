self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('notificationclick', (event) => {
  // Firebase must not consume the click before the app's navigation handler.
  event.stopImmediatePropagation();
  event.notification.close();
  const data = event.notification.data;
  const destination = data?.url || data?.FCM_MSG?.data?.url || data?.FCM_MSG?.fcmOptions?.link || '/';
  const url = new URL(destination, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const matchingClient =
        clients.find((client) => client.url === url) ||
        clients.find((client) => new URL(client.url).origin === self.location.origin);

      if (matchingClient) {
        try {
          await matchingClient.focus();
          const client = await matchingClient.navigate(url);
          if (client) {
            client.postMessage({ type: 'PUSH_NOTIFICATION_CLICK', url });
            return;
          }
        } catch (error) {
          console.error('Failed to navigate the existing app window from a push notification:', error);
        }
      }

      await self.clients.openWindow(url);
    })()
  );
});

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

  return self.registration.showNotification(title, {
    body: notification.body || 'Добавено е ново събитие.',
    icon: '/android-chrome-192x192.png',
    data: { url: notification.url || '/' },
  });
});
