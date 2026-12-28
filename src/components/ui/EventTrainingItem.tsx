import { EventItem } from '@/components';
import { QUERY_KEYS } from '@/constants';

type Props = {
  id: string;
  hall: string;
  hallId: string;
  dateTime: Date;
  isCurrent?: boolean;
  badge?: string;
  message?: string;
};

const EventTrainingItem = ({ hall, hallId, dateTime, id, isCurrent, badge, message }: Props) => {
  return (
    <EventItem
      eventId={id}
      queryKey={QUERY_KEYS.TRAINING}
      isCurrent={isCurrent}
      title="Тренировка"
      calendarTitle="Тренировка"
      hall={hall}
      hallId={hallId}
      dateTime={dateTime}
      badge={badge}
      message={message}
      isFuture
    />
  );
};

export { EventTrainingItem };
