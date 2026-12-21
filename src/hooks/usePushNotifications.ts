import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts';
import {
  disablePushNotifications,
  enablePushNotifications,
  getPushNotificationsEnabled,
  requestPushNotificationPermission,
} from '@/lib/pushNotifications';
import { toast } from 'sonner';

const getStorageKey = (userId: string) => `pushNotifications:${userId}`;
const hasPermission = () => 'Notification' in window && Notification.permission === 'granted';

const readCachedStatus = (userId: string) => {
  if (!hasPermission()) return false;

  try {
    const value = localStorage.getItem(getStorageKey(userId));
    return value === 'true' ? true : value === 'false' ? false : undefined;
  } catch (error) {
    console.error('Failed to read cached push notification status:', error);
    return undefined;
  }
};

const cacheStatus = (userId: string, enabled: boolean) => {
  try {
    localStorage.setItem(getStorageKey(userId), String(enabled));
  } catch (error) {
    console.error('Failed to cache push notification status:', error);
  }
};

export const usePushNotifications = () => {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  const queryKey = ['pushNotifications', userId] as const;
  const isChanging = useIsMutating({ mutationKey: queryKey }) > 0;

  const status = useQuery({
    queryKey,
    enabled: !!userId,
    initialData: () => (userId ? readCachedStatus(userId) : undefined),
    initialDataUpdatedAt: 0,
    staleTime: 60 * 1000,
    retry: false,
    queryFn: async ({ signal }) => {
      try {
        const enabled = await getPushNotificationsEnabled();
        if (userId && !signal.aborted) cacheStatus(userId, enabled);
        return enabled;
      } catch (error) {
        console.error('Failed to load push notification status:', error);
        toast.error(error instanceof Error ? error.message : 'Неуспешно зареждане на настройката за известия.');
        throw error;
      }
    },
  });

  const mutation = useMutation({
    mutationKey: queryKey,
    onMutate: () => queryClient.cancelQueries({ queryKey }),
    mutationFn: async (enabled: boolean) => {
      if (!userId) throw new Error('Влезте в профила си, за да промените известията.');

      if (enabled) {
        await enablePushNotifications();
      } else {
        await disablePushNotifications();
      }
      return enabled;
    },
    onSuccess: (enabled) => {
      if (userId) cacheStatus(userId, enabled);
      queryClient.setQueryData(queryKey, enabled);
    },
  });

  return {
    enabled: hasPermission() && (status.data ?? false),
    isStatusKnown: status.data !== undefined,
    isLoading: status.isLoading || isChanging,
    isChanging,
    setEnabled: async (enabled: boolean) => {
      // Request permission in the click handler, before any asynchronous query work.
      if (enabled) await requestPushNotificationPermission();
      return mutation.mutateAsync(enabled);
    },
  };
};
