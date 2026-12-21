import { DropdownMenuItem } from './DropdownMenu';
import { useAuth } from '@/contexts';
import { buttonVariants } from './Button';
import { Bell, Loader2 } from 'lucide-react';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { toast } from 'sonner';

const PushNotificationSettings = () => {
  const { user } = useAuth();
  const { enabled: isEnabled, isLoading: isBusy, setEnabled } = usePushNotifications();

  const handleToggle = async () => {
    try {
      await setEnabled(!isEnabled);
      toast.success(isEnabled ? 'Известията са изключени.' : 'Известията са включени.');
    } catch (error) {
      console.error('Failed to update push notification subscription:', error);
      toast.error(error instanceof Error ? error.message : 'Неуспешна промяна на настройката за известия.');
    }
  };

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
