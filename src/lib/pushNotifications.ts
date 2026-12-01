import { firebaseConfig } from '@/config';
import { environment } from '@/config/environment';
import { getApp } from 'firebase/app';
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging';
import { getFunctions, httpsCallable } from 'firebase/functions';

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

const getMessagingInstance = async () => {
  if (!(await isSupported())) {
    throw new Error('Push известията не се поддържат от този браузър.');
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

export const getPushNotificationsEnabled = async () => {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  const { token } = await getCurrentPushToken();
  const response = await getPushSubscriptionStatus({ token });
  return response.data.enabled;
};

export const enablePushNotifications = async () => {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    throw new Error('Push известията не се поддържат от това устройство.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Разрешете известията от настройките на браузъра или устройството.'
        : 'Разрешението за известия не е дадено.'
    );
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
