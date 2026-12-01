import { DropdownMenuItem } from './DropdownMenu';
import { useAuth } from '@/contexts';
import { buttonVariants } from './Button';
import { Bell, Loader2 } from 'lucide-react';
import {
  disablePushNotifications,
  enablePushNotifications,
  getPushNotificationsEnabled,
  requestPushNotificationPermission,
} from '@/lib/pushNotifications';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

const pushNotificationStatusCache = new Map<string, boolean>();

const PushNotificationSettings = () => {
  const { user } = useAuth();
  const cachedStatus = user?.id ? pushNotificationStatusCache.get(user.id) : undefined;
  const [isEnabled, setIsEnabled] = useState(cachedStatus ?? false);
  const [isLoading, setIsLoading] = useState(false);
  const [isStatusLoading, setIsStatusLoading] = useState(cachedStatus === undefined);

  useEffect(() => {
    let isMounted = true;
    const userId = user?.id;
    const hasCachedStatus = !!userId && pushNotificationStatusCache.has(userId);

    const loadStatus = async () => {
      try {
        if (!userId || !('Notification' in window) || Notification.permission !== 'granted') {
          if (userId) {
            pushNotificationStatusCache.set(userId, false);
          }
          setIsStatusLoading(false);
          return;
        }

        const enabled = await getPushNotificationsEnabled();
        if (isMounted) {
          pushNotificationStatusCache.set(userId, enabled);
          setIsEnabled(enabled);
        }
      } catch (error) {
        console.error('Failed to load push notification status:', error);
        if (isMounted) {
          toast.error(error instanceof Error ? error.message : 'Неуспешно зареждане на настройката за известия.');
        }
      } finally {
        if (isMounted) {
          setIsStatusLoading(false);
        }
      }
    };

    setIsStatusLoading(!hasCachedStatus);

    void loadStatus();
    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  const handleToggle = async () => {
    try {
      if (isEnabled) {
        setIsLoading(true);
        await disablePushNotifications();
        setIsEnabled(false);
        if (user?.id) {
          pushNotificationStatusCache.set(user.id, false);
        }
        toast.success('Известията са изключени.');
      } else {
        await requestPushNotificationPermission();
        setIsLoading(true);
        await enablePushNotifications();
        setIsEnabled(true);
        if (user?.id) {
          pushNotificationStatusCache.set(user.id, true);
        }
        toast.success('Известията са включени.');
      }
    } catch (error) {
      console.error('Failed to update push notification subscription:', error);
      toast.error(error instanceof Error ? error.message : 'Неуспешна промяна на настройката за известия.');
    } finally {
      setIsLoading(false);
    }
  };

  const isBusy = isLoading || isStatusLoading;

  return (
    <DropdownMenuItem
      role="switch"
      aria-checked={isEnabled}
      aria-busy={isBusy}
      aria-label="Известия"
      disabled={isBusy || !user}
      onSelect={(event) => {
        event.preventDefault();
        void handleToggle();
      }}
      className={`${buttonVariants({ variant: 'ghost', size: 'sm' })} relative w-full justify-between text-popover-foreground data-[disabled]:opacity-100`}>
      <span className="flex items-center gap-2">
        <Bell />
        Известия
      </span>
      <span
        aria-hidden="true"
        className={`relative flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
          isEnabled ? 'bg-primary' : 'bg-input'
        }`}>
        <span
          className={`h-4 w-4 rounded-full bg-background shadow transition-transform ${
            isEnabled ? 'translate-x-4' : 'translate-x-0'
          }`}></span>
      </span>
      {isBusy ? (
        <span className="absolute inset-0 z-10 flex items-center justify-center bg-popover/80" aria-hidden="true">
          <Loader2 className="animate-spin" />
        </span>
      ) : null}
    </DropdownMenuItem>
  );
};

export { PushNotificationSettings };
