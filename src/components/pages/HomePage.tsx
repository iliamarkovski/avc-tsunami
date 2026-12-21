import {
  Button,
  EventsTabs,
  FutureEventsList,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components';
import { LOCAL_STORAGE_VIEW } from '@/constants';
import { useData } from '@/contexts';
import { getUnconfirmedEventSummary, isCoachRole } from '@/lib';
import { ReactNode, useState } from 'react';
import { PushNotificationsBanner } from '@/components/ui/PushNotificationsBanner';
import { TriangleAlert } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

type Views = 'list' | 'tabs';

const VALUES = {
  TABS: 'tabs',
  LIST: 'list',
} as const;

const OPTIONS: { label: string; value: Views }[] = [
  { label: 'Списък', value: VALUES.LIST },
  { label: 'Табове', value: VALUES.TABS },
];

const ViewComponent: Record<Views, ReactNode> = {
  list: <FutureEventsList />,
  tabs: <EventsTabs />,
};

const HomePage = () => {
  const { data, isLoading } = useData();
  const location = useLocation();
  const navigate = useNavigate();
  const { loggedInUser } = data;
  const userId = !isLoading && loggedInUser?.isMember ? loggedInUser.id : undefined;
  const canVoteVolleyMania = !!loggedInUser && (loggedInUser.isActive || isCoachRole(loggedInUser.role));
  const unconfirmedSummary = getUnconfirmedEventSummary(data, userId, canVoteVolleyMania);
  const unconfirmedEventsCount = unconfirmedSummary.totalCount;
  const unconfirmedCategories = [
    {
      key: 'training',
      label: unconfirmedSummary.training.count === 1 ? 'Тренировка' : 'Тренировки',
      ...unconfirmedSummary.training,
    },
    { key: 'ivl', label: 'IVL', ...unconfirmedSummary.ivl },
    { key: 'volleymania', label: 'Volley Mania', ...unconfirmedSummary.volleymania },
  ].filter((category) => category.count > 0);

  const savedView = localStorage.getItem(LOCAL_STORAGE_VIEW) as Views | null;
  const [value, setValue] = useState<Views>(savedView || (!!loggedInUser ? VALUES.LIST : VALUES.TABS));

  const handleChange = (view: Views) => {
    setValue(view);
    localStorage.setItem(LOCAL_STORAGE_VIEW, view);
    if (location.hash) {
      navigate({ pathname: location.pathname, search: location.search, hash: '' }, { replace: true });
    }
  };

  return (
    <div className="grid gap-4">
      <PushNotificationsBanner />
      {unconfirmedEventsCount > 0 ? (
        <aside
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-destructive/50 bg-destructive/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
            <div>
              <p className="font-semibold leading-tight">
                {unconfirmedEventsCount === 1
                  ? 'Имате 1 събитие с непотвърдено присъствие'
                  : `Имате ${unconfirmedEventsCount} събития с непотвърдено присъствие`}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">Потвърдете или откажете присъствието си.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 sm:shrink-0">
            {unconfirmedCategories.map(({ key, label, count, eventId }) =>
              eventId ? (
                <Button
                  key={key}
                  asChild
                  variant="outline"
                  size="sm"
                  className="shrink-0 rounded-full border-destructive/40 bg-background px-3 text-destructive shadow-sm hover:border-destructive hover:bg-destructive/10 hover:text-destructive">
                  <Link to={`#${encodeURIComponent(`event-${key}-${eventId}`)}`}>
                    <span>{label}</span>
                    <span className="flex size-5 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
                      {count}
                    </span>
                  </Link>
                </Button>
              ) : null
            )}
          </div>
        </aside>
      ) : null}
      {!!loggedInUser ? (
        <Select value={value} onValueChange={(view) => handleChange(view as Views)}>
          <SelectTrigger className="w-[180px]">
            Изглед: <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}

      {ViewComponent[value]}
    </div>
  );
};

export { HomePage };
