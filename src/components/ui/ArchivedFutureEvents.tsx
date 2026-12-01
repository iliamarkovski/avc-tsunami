import {
  EventMatchItem,
  EventTrainingItem,
  Matches,
  NotFoundEvents,
  Skeleton,
  Training,
} from '@/components';
import { QUERY_KEYS } from '@/constants';
import { useData } from '@/contexts';
import { Filter, useLiveData } from '@/hooks';
import { getDateByTimestamp, getNameById } from '@/lib';
import { useMemo } from 'react';

type ArchivedEvent =
  | ({ tag: 'training'; badge: string } & Training)
  | ({ tag: 'ivl' | 'volleymania'; badge: string } & Matches);

const ArchivedFutureEvents = () => {
  const { data } = useData();
  const { halls, teams } = data;
  const todayStart = useMemo(() => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
  }, []);

  const dateFilter: Filter[] = useMemo(
    () => [
      {
        field: 'dateTime',
        operator: '<',
        value: todayStart,
      },
    ],
    [todayStart]
  );

  const { data: training, loading: trainingLoading } = useLiveData<Training[]>(
    QUERY_KEYS.TRAINING,
    undefined,
    dateFilter
  );
  const { data: ivl, loading: ivlLoading } = useLiveData<Matches[]>(QUERY_KEYS.IVL, undefined, dateFilter);
  const { data: volleymania, loading: volleymaniaLoading } = useLiveData<Matches[]>(
    QUERY_KEYS.VOLLEYMANIA,
    undefined,
    dateFilter
  );

  const sortedEvents = useMemo(() => {
    const taggedEvents: ArchivedEvent[] = [
      ...(training ?? []).map((event) => ({
        ...event,
        tag: 'training' as const,
        badge: 'Тренировка',
      })),
      ...(ivl ?? []).map((event) => ({
        ...event,
        tag: 'ivl' as const,
        badge: 'IVL',
      })),
      ...(volleymania ?? []).map((event) => ({
        ...event,
        tag: 'volleymania' as const,
        badge: 'Volley Mania',
      })),
    ];

    return taggedEvents.sort(
      (a, b) => getDateByTimestamp(b.dateTime).getTime() - getDateByTimestamp(a.dateTime).getTime()
    );
  }, [training, ivl, volleymania]);

  if (trainingLoading || ivlLoading || volleymaniaLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
    );
  }

  if (sortedEvents.length === 0) {
    return <NotFoundEvents description="Няма архивирани събития" />;
  }

  return (
    <div className="grid gap-4">
      {sortedEvents.map((event) => {
        const hall = getNameById(halls, event.hall);
        const dateTime = getDateByTimestamp(event.dateTime);

        if (!('opponent' in event)) {
          return (
            <EventTrainingItem
              key={event.id}
              id={event.id!}
              dateTime={dateTime}
              hall={hall}
              badge={event.badge}
              message={event.message}
            />
          );
        }

        const opponent = getNameById(teams, event.opponent);
        return (
          <EventMatchItem
            key={event.id}
            id={event.id!}
            dateTime={dateTime}
            hall={hall}
            isHost={event.host}
            opponent={opponent}
            gamesHost={event.gamesHost}
            gamesGuest={event.gamesGuest}
            recordingUrl={event.recordingLink}
            statisticsUrl={event.statisticsDocUrl || null}
            badge={event.badge}
            queryKey={event.tag}
            message={event.message}
          />
        );
      })}
    </div>
  );
};

export { ArchivedFutureEvents };
