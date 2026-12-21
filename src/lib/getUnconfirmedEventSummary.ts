type EventWithResponses = {
  id?: string;
  responses?: Record<string, { answer: 'yes' | 'no' }>;
};

type EventGroups = {
  training: EventWithResponses[];
  ivl: EventWithResponses[];
  volleymania: EventWithResponses[];
};

const getCategorySummary = (events: EventWithResponses[], userId?: string) => {
  const unconfirmedEvents = userId ? events.filter((event) => !event.responses?.[userId]?.answer) : [];

  return {
    count: unconfirmedEvents.length,
    eventId: unconfirmedEvents.find((event) => event.id)?.id,
  };
};

export const getUnconfirmedEventSummary = (
  events: EventGroups,
  userId?: string,
  canVoteVolleyMania = true
) => {
  const summary = {
    training: getCategorySummary(events.training, userId),
    ivl: getCategorySummary(events.ivl, userId),
    volleymania: canVoteVolleyMania ? getCategorySummary(events.volleymania, userId) : getCategorySummary([], userId),
  };

  return {
    ...summary,
    totalCount: summary.training.count + summary.ivl.count + summary.volleymania.count,
  };
};
