import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EventMatchItem,
  Matches,
  Names,
  NotFoundEvents,
  Skeleton,
} from '@/components';
import { useAuth } from '@/contexts';
import { db } from '@/config';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { getDateByTimestamp, getNameById } from '@/lib';
import { QueryKeys } from '@/types';
import { useQuery } from '@tanstack/react-query';
import { useTodayStart } from '@/hooks/useTodayStart';
import { toast } from 'sonner';

type Props = {
  queryKey: QueryKeys;
  halls: Names[];
  teams: Names[];
};

const ArchivedEvents = ({ queryKey, halls, teams }: Props) => {
  const { user } = useAuth();
  const todayStart = useTodayStart();
  const { data: events, isLoading, isError } = useQuery({
    queryKey: ['archivedEvents', user?.id, queryKey, todayStart.getTime()],
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    queryFn: async () => {
      try {
        const snapshot = await getDocs(query(collection(db, queryKey), where('dateTime', '<', todayStart)));
        return snapshot.docs.map((document) => ({ ...document.data(), id: document.id }) as Matches);
      } catch (error) {
        console.error('Failed to load archived events:', error);
        toast.error('Неуспешно зареждане на архива.');
        throw error;
      }
    },
  });

  const sortedEvents =
    events &&
    [...events].sort((a, b) => {
      const dateA = getDateByTimestamp(a.dateTime).getTime();
      const dateB = getDateByTimestamp(b.dateTime).getTime();

      return dateA - dateB;
    });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardDescription>
            <Skeleton className="h-5" />
          </CardDescription>
          <CardTitle>
            <Skeleton className="h-8" />
          </CardTitle>
          <CardDescription>
            <Skeleton className="h-5" />
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (isError) {
    return <p role="alert">Неуспешно зареждане на архива. Затворете го и опитайте отново.</p>;
  }

  if (events && events.length === 0) {
    return <NotFoundEvents description="Няма архивирани събития" />;
  }

  return (
    <>
      {sortedEvents?.map((event) => {
        const hall = getNameById(halls, event.hall);
        const opponent = getNameById(teams, event.opponent);
        const dateTime = getDateByTimestamp(event.dateTime);
        return (
          <EventMatchItem
            key={event.id}
            id={event.id!}
            dateTime={dateTime}
            hall={hall}
            hallId={event.hall}
            isHost={event.host}
            opponent={opponent}
            gamesHost={event.gamesHost}
            gamesGuest={event.gamesGuest}
            recordingUrl={event.recordingLink}
            statisticsUrl={event.statisticsDocUrl || null}
            queryKey={queryKey}
          />
        );
      })}
    </>
  );
};

export { ArchivedEvents };
