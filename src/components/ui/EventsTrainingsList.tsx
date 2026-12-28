import { EventTrainingItem, NotFoundEvents } from '@/components';
import { useData } from '@/contexts';
import { getDateByTimestamp, getNameById } from '@/lib';

const EventsTrainingsList = () => {
  const { data } = useData();
  const { halls, training } = data;

  if (!training || training.length === 0) {
    return <NotFoundEvents />;
  }

  return (
    <div className="grid gap-4">
      {training.map((event, index) => {
        const hall = getNameById(halls, event.hall);
        const dateTime = getDateByTimestamp(event.dateTime);

        return (
          <EventTrainingItem
            key={event.id}
            id={event.id!}
            dateTime={dateTime}
            hall={hall}
            hallId={event.hall}
            isCurrent={index === 0}
            message={event.message}
          />
        );
      })}
    </div>
  );
};

export { EventsTrainingsList };
