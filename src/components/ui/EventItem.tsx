import {
  Alert,
  AlertTitle,
  Badge,
  buttonVariants,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  EventResponse,
  Matches,
  Training,
} from '@/components';
import { useData } from '@/contexts';
import { useUsersByResponse } from '@/hooks';
import { cn, getDataById, getTownLabel, isCoachRole, wrapUrlsInLinks } from '@/lib';
import { useMutation } from '@tanstack/react-query';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { google, ics, CalendarEvent } from 'calendar-link';
import { format, subMinutes } from 'date-fns';
import { EventOptions, EventType, QueryKeys, Roles } from '@/types';
import { QUERY_KEYS, TEAM_NAME } from '@/constants';
import { CalendarPlus, Volleyball } from 'lucide-react';
import { setDocument, updateDocument } from '@/api';
import { bg } from 'date-fns/locale';
import { toast } from 'sonner';

type EventResponseType = {
  responses?: Record<
    string,
    {
      answer: EventOptions;
      name: string;
      role: Roles;
    }
  >;
};

type Props = {
  isCurrent?: boolean;
  isFuture?: boolean;
  children?: ReactNode;
  queryKey: QueryKeys;
  eventId: string;
  dateTime: Date;
  title: ReactNode;
  calendarTitle: string;
  hall: string;
  hallId: string;
  badge?: string;
  message?: string;
};

const prefix: Record<EventType, string> = {
  training: '',
  ivl: '[IVL] ',
  volleymania: '[Volley Mania] ',
};

const suffix: Record<EventType, string> = {
  training: ` ${TEAM_NAME}`,
  ivl: '',
  volleymania: '',
};

const getEventInfo = ({
  title,
  location,
  warmupTime,
  startTime,
  eventType,
  canSeeDetails,
}: {
  title: string;
  location: string;
  warmupTime: Date;
  startTime: Date;
  eventType: EventType;
  canSeeDetails: boolean;
}): CalendarEvent => ({
  title: prefix[eventType] + title + suffix[eventType],
  location: `зала ${location}`,
  start: canSeeDetails ? warmupTime : startTime,
  duration: [eventType === QUERY_KEYS.TRAINING ? (canSeeDetails ? 2 : 1.75) : canSeeDetails ? 2.75 : 2, 'hour'],
  description: canSeeDetails
    ? `Загрявка: ${format(warmupTime, 'HH:mm')}ч; Начало: ${format(startTime, 'HH:mm')}ч.`
    : undefined,
});

const EventItem = ({
  isCurrent,
  children,
  queryKey,
  eventId,
  dateTime,
  title,
  calendarTitle,
  hall,
  hallId,
  badge,
  message,
  isFuture,
}: Props) => {
  const { data } = useData();
  const { loggedInUser } = data;
  const hallTown = data.halls?.find((item) => item.id === hallId)?.town;
  const location = useLocation();
  const navigate = useNavigate();
  const { hash, key } = location;
  const cardRef = useRef<HTMLDivElement>(null);
  const [isCalendarDialogOpen, setIsCalendarDialogOpen] = useState(false);
  const htmlId = `event-${queryKey}-${eventId}`;
  const isTargeted = hash === `#${encodeURIComponent(htmlId)}`;

  useEffect(() => {
    if (!isTargeted) return;

    const frame = requestAnimationFrame(() => {
      cardRef.current?.scrollIntoView({ block: 'start' });
    });

    return () => cancelAnimationFrame(frame);
  }, [isTargeted, htmlId, key]);

  const eventResponses = getDataById(data[queryKey] as Training[] | Matches[], eventId) as
    | EventResponseType
    | undefined;
  const responsesData = useUsersByResponse(eventResponses?.responses);

  const answer = loggedInUser ? eventResponses?.responses?.[loggedInUser.id!]?.answer : undefined;
  const formattedDate = format(dateTime, 'dd.MM.yyyy');
  const time = format(dateTime, 'HH:mm');
  const timeDiff = queryKey === QUERY_KEYS.TRAINING ? subMinutes(dateTime, 15) : subMinutes(dateTime, 45);
  const warmupTime = format(timeDiff, 'HH:mm');
  const dayOfWeek = format(dateTime, 'EEEE', { locale: bg });

  const isWarmUpStarted = new Date() >= timeDiff;
  const isEventStarted = new Date() >= dateTime;

  const isUserActive = loggedInUser?.isActive;
  const userRole = loggedInUser?.role;
  const isVolleyMania = queryKey === QUERY_KEYS.VOLLEYMANIA;

  const isAdmin = loggedInUser?.isAdmin || loggedInUser?.isSuperAdmin;

  const canVote = useMemo(
    () => !!loggedInUser && (isCoachRole(userRole) || !(!isUserActive && isVolleyMania)),
    [loggedInUser, isUserActive, isVolleyMania, userRole]
  );

  const canSeeResultsOnly = useMemo(
    () => isCurrent && !!loggedInUser && isAdmin && !isUserActive && isVolleyMania,
    [isCurrent, loggedInUser, queryKey]
  );

  const canSeeDetails = useMemo(
    () =>
      isFuture &&
      !!loggedInUser &&
      !isEventStarted &&
      (isCoachRole(userRole) || !(!isUserActive && isVolleyMania) || isAdmin),
    [isCurrent, loggedInUser, queryKey]
  );

  const isAppleDevice =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod|Macintosh/i.test(navigator.userAgent) || navigator.platform.startsWith('Mac'));
  const isIOS =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/i.test(navigator.userAgent) ||
      (navigator.platform.startsWith('Mac') && navigator.maxTouchPoints > 1));

  useEffect(() => {
    if (!isAppleDevice || !isFuture) return;

    const closeDialog = () => setIsCalendarDialogOpen(false);
    const handleVisibilityChange = () => {
      if (document.hidden) closeDialog();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', closeDialog);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', closeDialog);
    };
  }, [isAppleDevice, isFuture]);

  const calendarEvent = getEventInfo({
    title: calendarTitle,
    location: hall,
    warmupTime: timeDiff,
    startTime: dateTime,
    eventType: queryKey as EventType,
    canSeeDetails: !!canSeeDetails,
  });

  const handleAppleCalendarClick = () => {
    const calendarUrl = ics(calendarEvent);
    const dataSeparator = calendarUrl.indexOf(',');

    if (!calendarUrl.startsWith('data:text/calendar') || dataSeparator < 0) {
      throw new Error('Unable to generate an Apple Calendar event file.');
    }

    const calendarFile = new Blob([decodeURIComponent(calendarUrl.slice(dataSeparator + 1))], {
      type: 'text/calendar;charset=utf-8',
    });
    const fileUrl = URL.createObjectURL(calendarFile);
    const downloadLink = document.createElement('a');
    downloadLink.href = fileUrl;
    downloadLink.download = `event-${format(dateTime, 'yyyy-MM-dd')}.ics`;
    document.body.append(downloadLink);
    downloadLink.click();
    downloadLink.remove();
    window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);

    if (!isIOS) {
      toast.info('Отворете изтегления .ics файл, за да го добавите в Apple календар.');
    }
  };

  const saveResponseMutation = useMutation({
    mutationKey: ['saveResponse', eventId],
    mutationFn: async (selectedValue: string) => {
      if (!loggedInUser) throw new Error('Cannot save a response without a logged-in user.');

      if (eventResponses) {
        await updateDocument(queryKey, eventId, {
          responses: {
            ...eventResponses.responses,
            [loggedInUser.id!]: { answer: selectedValue },
          },
        });
      } else {
        await setDocument(queryKey, eventId, {
          responses: {
            [loggedInUser.id!]: { answer: selectedValue },
          },
        });
      }
    },
    onSuccess: () => {
      if (location.hash) {
        navigate(
          { pathname: location.pathname, search: location.search, hash: '' },
          { replace: true, state: location.state, preventScrollReset: true }
        );
      }
    },
    onError: (error) => {
      console.error('Error saving response:', error);
      toast.error('Възникна грешка. Моля, опитайте отново по-късно.');
    },
  });

  const handleChange = (value: string) => {
    saveResponseMutation.mutate(value);
  };

  return (
    <Card
      ref={cardRef}
      id={htmlId}
      className={cn('event-card text-center', {
        'bg-blue-400/10': isCurrent && !answer,
        'bg-green-400/10': answer === 'yes',
        'bg-red-400/10': answer === 'no',
      })}>
      <CardHeader>
        {(canVote && !answer) || badge ? (
          <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
            {canVote && !answer && !isWarmUpStarted && (
              <Badge variant="destructive" className="animate-pulse">
                НЕПОТВЪРДЕНО ПРИСЪСТВИЕ
              </Badge>
            )}
            {badge && (
              <Badge variant="outline" className="flex items-center gap-1 font-bold">
                <Volleyball className="size-4" />
                {badge}
              </Badge>
            )}
          </div>
        ) : null}

        {canSeeDetails ? (
          <>
            <CardDescription>
              Дата: {formattedDate}г. ({dayOfWeek})
            </CardDescription>
            <CardDescription>Загрявка: {warmupTime}ч.</CardDescription>
            <CardDescription>Начало: {time}ч.</CardDescription>
          </>
        ) : (
          <>
            <CardDescription>
              {formattedDate}г. | {time}ч.
            </CardDescription>
          </>
        )}
        <CardTitle>{title}</CardTitle>
        <CardDescription>зала {hall}{hallTown ? `, ${getTownLabel(hallTown)}` : ''}</CardDescription>

        {(canVote || canSeeResultsOnly) && message ? (
          <Alert className="!mt-5 w-auto self-center border-secondary">
            <AlertTitle className="break-word mb-0 font-light italic">
              <span className="animate-pulse not-italic">⚠️</span>{' '}
              <span dangerouslySetInnerHTML={{ __html: wrapUrlsInLinks(message) }}></span>
            </AlertTitle>
          </Alert>
        ) : null}

        {children}

        {isFuture ? (
          <div className="flex flex-col items-center">
            {canVote || canSeeResultsOnly ? (
              <EventResponse
                onChange={handleChange}
                data={responsesData}
                selectedValue={answer}
                hideSelection={canSeeResultsOnly || isWarmUpStarted}
              />
            ) : null}

            {isFuture ? (
              isAppleDevice ? (
                <Dialog open={isCalendarDialogOpen} onOpenChange={setIsCalendarDialogOpen}>
                  <DialogTrigger asChild>
                    <button type="button" className={cn(buttonVariants(), 'mt-5')}>
                      <CalendarPlus /> Добави в календар
                    </button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Добави в календар</DialogTitle>
                      <DialogDescription>Избери календар, в който да добавиш събитието.</DialogDescription>
                    </DialogHeader>
                    <div className="grid grid-cols-2 gap-3">
                      <a
                        href={google(calendarEvent)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setIsCalendarDialogOpen(false)}
                        className={cn(
                          buttonVariants(),
                          'h-auto min-w-0 flex-col whitespace-normal bg-blue-600 px-2 py-3 text-center text-xs text-white shadow-sm hover:bg-blue-700 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 min-[380px]:text-sm'
                        )}>
                        <img src="/icons/google-calendar.svg" alt="" className="size-5 object-contain" />
                        Google календар
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setIsCalendarDialogOpen(false);
                          handleAppleCalendarClick();
                        }}
                        className={cn(
                          buttonVariants(),
                          'h-auto min-w-0 flex-col whitespace-normal bg-slate-800 px-2 py-3 text-center text-xs text-white shadow-sm hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 min-[380px]:text-sm'
                        )}>
                        <img src="/icons/apple-logo.svg" alt="" className="size-5 object-contain invert" />
                        Apple календар
                      </button>
                    </div>
                  </DialogContent>
                </Dialog>
              ) : (
                <a
                  className={cn(buttonVariants(), 'mt-5')}
                  href={google(calendarEvent)}
                  target="_blank"
                  rel="noopener noreferrer">
                  <CalendarPlus /> Добави в календар
                </a>
              )
            ) : null}
          </div>
        ) : null}
      </CardHeader>
    </Card>
  );
};

export { EventItem };
