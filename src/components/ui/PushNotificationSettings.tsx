import { DropdownMenuItem } from './DropdownMenu';
import { useAuth } from '@/contexts';
import {
  arePushNotificationsSupported,
  disablePushNotifications,
  enablePushNotifications,
  getPushNotificationsEnabled,
} from '@/lib/pushNotifications';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

const PushNotificationSettings = () => {
  const { user } = useAuth();
  const [isSupported, setIsSupported] = useState<boolean | null>(null);
  const [isEnabled, setIsEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isStatusLoading, setIsStatusLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const loadStatus = async () => {
      try {
        const supported = await arePushNotificationsSupported();
        if (!isMounted) return;

        setIsSupported(supported);
        if (!supported || !user) {
          setIsStatusLoading(false);
          return;
        }

        const enabled = await getPushNotificationsEnabled();
        if (isMounted) {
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

    void loadStatus();
    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  const handleToggle = async () => {
    setIsLoading(true);
    try {
      if (isEnabled) {
        await disablePushNotifications();
        setIsEnabled(false);
        toast.success('Известията са изключени за това устройство.');
      } else {
        await enablePushNotifications();
        setIsEnabled(true);
        toast.success('Известията за нови събития са включени.');
      }
    } catch (error) {
      console.error('Failed to update push notification subscription:', error);
      toast.error(error instanceof Error ? error.message : 'Неуспешна промяна на настройката за известия.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <DropdownMenuItem
      role="switch"
      aria-checked={isEnabled}
      aria-label="Известия"
      disabled={isLoading || isStatusLoading || isSupported !== true || !user}
      title={isSupported === false ? 'Това устройство не поддържа push известия.' : undefined}
      onSelect={(event) => {
        event.preventDefault();
        void handleToggle();
      }}
      className="justify-between py-2">
      <span>Известия</span>
      <span
        aria-hidden="true"
        className={`relative flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
          isEnabled ? 'bg-primary' : 'bg-input'
        }`}>
        <span
          className={`h-4 w-4 rounded-full bg-background shadow transition-transform ${
            isEnabled ? 'translate-x-4' : 'translate-x-0'
          }`}>
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        </span>
      </span>
    </DropdownMenuItem>
  );
};

export { PushNotificationSettings };
