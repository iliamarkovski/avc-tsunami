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
import { Filter, useLiveData } from '@/hooks';
import { getDateByTimestamp, getNameById } from '@/lib';
import { QueryKeys } from '@/types';
import { useMemo } from 'react';

type Props = {
  queryKey: QueryKeys;
  halls: Names[];
  teams: Names[];
};

const ArchivedEvents = ({ queryKey, halls, teams }: Props) => {
  const todayStart = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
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

  const { data: events, loading: isLoading } = useLiveData<Matches[]>(queryKey, undefined, dateFilter);

  const sortedEvents = events?.sort((a, b) => {
    const dateA = getDateByTimestamp(a.dateTime).getTime();
    const dateB = getDateByTimestamp(b.dateTime).getTime();

    return dateA - dateB;
  });

  if (isLoading) {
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
    </Card>;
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
