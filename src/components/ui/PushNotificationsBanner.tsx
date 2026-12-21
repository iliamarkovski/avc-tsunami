import { BellRing, Loader2 } from 'lucide-react';
import { Button } from './Button';
import { useAuth } from '@/contexts';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { toast } from 'sonner';

const PushNotificationsBanner = () => {
  const { user } = useAuth();
  const { enabled, isStatusKnown, isLoading, isChanging, setEnabled } = usePushNotifications();

  const handleEnable = async () => {
    try {
      await setEnabled(true);
      toast.success('Известията са включени.');
    } catch (error) {
      console.error('Failed to enable push notifications:', error);
      toast.error(error instanceof Error ? error.message : 'Неуспешно активиране на известията.');
    }
  };

  if (!user || !isStatusKnown || enabled) return null;

  return (
    <aside
      role="alert"
      className="flex flex-col gap-3 rounded-lg border border-amber-500/50 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <BellRing className="mt-0.5 size-5 shrink-0 text-amber-700 dark:text-amber-400" />
        <div>
          <p className="font-semibold">Известията са изключени</p>
          <p className="text-sm text-muted-foreground">
            Включете ги, за да получавате известия за тренировки и мачове.
          </p>
        </div>
      </div>
      <Button onClick={() => void handleEnable()} disabled={isLoading} className="shrink-0">
        {isChanging ? <Loader2 className="animate-spin" /> : null}
        Включи известията
      </Button>
    </aside>
  );
};

export { PushNotificationsBanner };
