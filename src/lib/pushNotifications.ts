import { firebaseConfig } from '@/config';
import { environment } from '@/config/environment';
import { getApp } from 'firebase/app';
import { deleteToken, getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { updateAppBadge } from '@/lib/updateAppBadge';

const FUNCTION_REGION = 'us-central1';
const PUSH_SERVICE_WORKER = '/firebase-messaging-sw.js';
const PUSH_SERVICE_WORKER_SCOPE = '/fcm/';

type PushSubscriptionRequest = {
  token: string;
  enabled: boolean;
};

type PushSubscriptionStatus = {
  token: string;
};

type PushSubscriptionResponse = {
  enabled: boolean;
};

const functions = getFunctions(getApp(), FUNCTION_REGION);
const updatePushSubscription = httpsCallable<PushSubscriptionRequest, PushSubscriptionResponse>(
  functions,
  'setPushSubscription'
);
const getPushSubscriptionStatus = httpsCallable<PushSubscriptionStatus, PushSubscriptionResponse>(
  functions,
  'getPushSubscriptionStatus'
);

const getUnsupportedMessagingRequirements = () => {
  const missing: string[] = [];

  if (!('indexedDB' in window)) missing.push('IndexedDB');
  if (!navigator.cookieEnabled) missing.push('бисквитки');
  if (!('serviceWorker' in navigator)) missing.push('Service Worker');
  if (!('PushManager' in window)) missing.push('Push API');
  if (!('Notification' in window)) missing.push('Notifications API');
  if (!('fetch' in window)) missing.push('Fetch API');
  if (
    typeof ServiceWorkerRegistration === 'undefined' ||
    !ServiceWorkerRegistration.prototype.hasOwnProperty('showNotification')
  ) {
    missing.push('ServiceWorkerRegistration.showNotification');
  }
  if (typeof PushSubscription === 'undefined' || !PushSubscription.prototype.hasOwnProperty('getKey')) {
    missing.push('PushSubscription.getKey');
  }

  return missing.length ? missing.join(', ') : 'достъпът до IndexedDB е блокиран';
};

const getMessagingInstance = async () => {
  if (!(await isSupported())) {
    throw new Error(
      `Push известията не са достъпни в тази сесия на браузъра. Липсва или е блокирано: ${getUnsupportedMessagingRequirements()}.`
    );
  }

  return getMessaging(getApp());
};

const registerPushServiceWorker = async () => {
  const config = encodeURIComponent(JSON.stringify(firebaseConfig));
  const serviceWorkerUrl = `${PUSH_SERVICE_WORKER}?config=${config}`;

  return navigator.serviceWorker.register(serviceWorkerUrl, {
    scope: PUSH_SERVICE_WORKER_SCOPE,
  });
};

const getCurrentPushToken = async () => {
  const vapidKey = environment.firebaseVapidKey;
  if (!vapidKey) {
    throw new Error('Липсва VAPID ключът за избрания Firebase проект.');
  }

  const messaging = await getMessagingInstance();
  const serviceWorkerRegistration = await registerPushServiceWorker();
  const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration });

  if (!token) {
    throw new Error('Неуспешно активиране на известията за това устройство.');
  }

  return { messaging, token };
};

export const arePushNotificationsSupported = isSupported;

export const listenForForegroundPushNotifications = async () => {
  const messaging = await getMessagingInstance();
  const registration = await registerPushServiceWorker();

  return onMessage(messaging, (payload) => {
    const badgeCount = Number(payload.data?.badgeCount);
    if (payload.data?.badgeCount !== undefined && Number.isSafeInteger(badgeCount) && badgeCount >= 0) {
      void updateAppBadge(badgeCount);
    }

    if (Notification.permission !== 'granted') return;

    void registration
      .showNotification(payload.data?.title || payload.notification?.title || 'AVC Tsunami', {
        body: payload.data?.body || payload.notification?.body || 'Добавено е ново събитие.',
        icon: '/android-chrome-192x192.png',
        data: { url: payload.data?.url || payload.fcmOptions?.link || '/' },
      })
      .catch((error: unknown) => {
        console.error('Failed to display a foreground push notification:', error);
      });
  });
};

export const getPushNotificationsEnabled = async () => {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  const { token } = await getCurrentPushToken();
  const response = await getPushSubscriptionStatus({ token });
  return response.data.enabled;
};

export const requestPushNotificationPermission = async () => {
  const missingApis: string[] = [];
  if (typeof Notification === 'undefined') missingApis.push('Notification API');
  if (!('serviceWorker' in navigator)) missingApis.push('Service Worker API');
  if (!window.isSecureContext) missingApis.push('HTTPS');

  if (missingApis.length) {
    throw new Error(`Push известията не са достъпни. Липсва или е блокирано: ${missingApis.join(', ')}.`);
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Разрешете известията от настройките на браузъра или устройството.'
        : 'Разрешението за известия не е дадено.'
    );
  }
};

export const enablePushNotifications = async () => {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    throw new Error('Разрешението за известия не е дадено.');
  }

  const { token } = await getCurrentPushToken();
  await updatePushSubscription({ token, enabled: true });
};

export const disablePushNotifications = async () => {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    throw new Error('Разрешете известията в настройките на браузъра, за да изключите абонамента.');
  }

  const { messaging, token } = await getCurrentPushToken();
  await updatePushSubscription({ token, enabled: false });
  await deleteToken(messaging);
};
