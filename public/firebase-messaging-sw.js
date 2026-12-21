self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

const navigateInApp = (client, url) =>
  new Promise((resolve) => {
    const channel = new MessageChannel();
    const finish = (handled) => {
      clearTimeout(timeout);
      channel.port1.close();
      resolve(handled);
    };
    const timeout = setTimeout(() => finish(false), 1000);
    channel.port1.onmessage = (event) => {
      if (event.data === 'PUSH_NOTIFICATION_CLICK_HANDLED') finish(true);
    };

    try {
      client.postMessage({ type: 'PUSH_NOTIFICATION_CLICK', url }, [channel.port2]);
    } catch (error) {
      console.error('Failed to hand off a push notification to the app:', error);
      channel.port2.close();
      finish(false);
    }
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
          if (await navigateInApp(matchingClient, url)) return;

          // Older or still-loading pages may not have a router listener yet.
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

const updateAppBadge = async (badgeCount) => {
  if (!Number.isSafeInteger(badgeCount) || badgeCount < 0) return;

  try {
    if (badgeCount > 0 && typeof self.navigator.setAppBadge === 'function') {
      await self.navigator.setAppBadge(badgeCount);
    } else if (badgeCount === 0 && typeof self.navigator.clearAppBadge === 'function') {
      await self.navigator.clearAppBadge();
    } else if (badgeCount === 0 && typeof self.navigator.setAppBadge === 'function') {
      await self.navigator.setAppBadge(0);
    }
  } catch (error) {
    console.error('Failed to update the app icon badge from a push message:', error);
  }
};

messaging.onBackgroundMessage((payload) => {
  const notification = payload.data || {};
  const title = notification.title || 'AVC Tsunami';

  const badgeCount = Number(notification.badgeCount);
  const badgeUpdate =
    notification.badgeCount !== undefined && Number.isSafeInteger(badgeCount) && badgeCount >= 0
      ? updateAppBadge(badgeCount)
      : Promise.resolve();

  return Promise.all([
    badgeUpdate,
    self.registration.showNotification(title, {
      body: notification.body || 'Добавено е ново събитие.',
      icon: '/android-chrome-192x192.png',
      data: { url: notification.url || '/' },
    }),
  ]);
});
