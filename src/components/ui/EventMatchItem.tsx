import { EventItem, IconLink, MatchTitle } from '@/components';
import { SquarePlay, FileText } from 'lucide-react';
import { useData } from '@/contexts';
import { QueryKeys } from '@/types';
import { TEAM_NAME } from '@/constants';

export type EventMatchProps = {
  id: string;
  isHost: boolean;
  hall: string;
  hallId: string;
  gamesHost?: string;
  gamesGuest?: string;
  dateTime: Date;
  opponent: string;
  recordingUrl?: string | null;
  statisticsUrl?: string | null;
  isCurrent?: boolean;
  isFuture?: boolean;
  queryKey: QueryKeys;
  badge?: string;
  message?: string;
};

const EventMatchItem = ({
  id,
  isHost,
  hall,
  hallId,
  gamesHost,
  gamesGuest,
  dateTime,
  opponent,
  recordingUrl,
  statisticsUrl,
  isCurrent,
  queryKey,
  badge,
  message,
  isFuture,
}: EventMatchProps) => {
  const { data } = useData();
  const { loggedInUser } = data;
  const canSeeStatistics = statisticsUrl && !!loggedInUser;
  const homeTeam = isHost ? TEAM_NAME : opponent;
  const guestTeam = isHost ? opponent : TEAM_NAME;
  const score = gamesHost && gamesGuest ? `${gamesHost}:${gamesGuest}` : 'vs';

  return (
    <EventItem
      eventId={id}
      queryKey={queryKey}
      isCurrent={isCurrent}
      dateTime={dateTime}
      title={<MatchTitle isHost={isHost} opponent={opponent} gamesHost={gamesHost} gamesGuest={gamesGuest} />}
      calendarTitle={`${homeTeam} ${score} ${guestTeam}`}
      hall={hall}
      hallId={hallId}
      badge={badge}
      message={message}
      isFuture={isFuture}>
      {recordingUrl || (statisticsUrl && !!loggedInUser) ? (
        <div className="!mt-6 flex flex-wrap items-center justify-center gap-3">
          {recordingUrl ? <IconLink href={recordingUrl} title="Видео" icon={SquarePlay} /> : null}

          {canSeeStatistics ? <IconLink href={statisticsUrl} title="Статистика" icon={FileText} /> : null}
        </div>
      ) : null}
    </EventItem>
  );
};

export { EventMatchItem };
