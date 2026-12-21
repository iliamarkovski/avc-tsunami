import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts';
import {
  arePushNotificationsSupported,
  listenForForegroundPushNotifications,
} from '@/lib/pushNotifications';

export const usePushNotificationNavigation = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    const handleClick = (event: MessageEvent<unknown>) => {
      const data = event.data;
      if (
        typeof data !== 'object' ||
        data === null ||
        !('type' in data) ||
        data.type !== 'PUSH_NOTIFICATION_CLICK' ||
        !('url' in data) ||
        typeof data.url !== 'string'
      ) {
        return;
      }

      const url = new URL(data.url, window.location.origin);
      if (url.origin !== window.location.origin) {
        console.error('Rejected a push notification destination from another origin.');
        return;
      }

      void navigate(`${url.pathname}${url.search}${url.hash}`);
      event.ports[0]?.postMessage('PUSH_NOTIFICATION_CLICK_HANDLED');
      event.ports[0]?.close();
    };

    navigator.serviceWorker.addEventListener('message', handleClick);
    return () => navigator.serviceWorker.removeEventListener('message', handleClick);
  }, [navigate]);

  useEffect(() => {
    if (!user?.id) return;

    let disposed = false;
    let unsubscribe: (() => void) | undefined;

    const listen = async () => {
      if (!(await arePushNotificationsSupported()) || disposed) return;

      const stop = await listenForForegroundPushNotifications();
      if (disposed) {
        stop();
      } else {
        unsubscribe = stop;
      }
    };

    void listen().catch((error: unknown) => {
      console.error('Failed to listen for foreground push notifications:', error);
    });

    return () => {
      disposed = true;
      unsubscribe?.();
    };
  }, [user?.id]);
};
