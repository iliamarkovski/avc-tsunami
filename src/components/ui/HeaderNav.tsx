import { Link, useLocation } from 'react-router-dom';
import { buttonVariants } from '@/components';
import { useData } from '@/contexts';
import { cn, getUnconfirmedEventSummary, isCoachRole } from '@/lib';

const LINKS = [
  {
    title: 'График',
    url: '/',
  },
  {
    title: 'Отбор',
    url: '/team',
  },
];

const HeaderNav = () => {
  const location = useLocation();
  const { data, isLoading } = useData();
  const { loggedInUser } = data;
  const userId = !isLoading && loggedInUser?.isMember ? loggedInUser.id : undefined;
  const canVoteVolleyMania = !!loggedInUser && (loggedInUser.isActive || isCoachRole(loggedInUser.role));
  const unconfirmedCount = getUnconfirmedEventSummary(data, userId, canVoteVolleyMania).totalCount;

  return (
    <nav className="flex items-center gap-1">
      {LINKS.map((link) => {
        const isActive = location.pathname === link.url;
        const isScheduleLink = link.url === '/';

        return (
          <div key={link.url} className={cn('relative isolate inline-flex', isScheduleLink && 'z-10')}>
            <Link
              to={link.url}
              title={isScheduleLink && unconfirmedCount > 0 ? `${unconfirmedCount} непотвърдени събития` : undefined}
              className={cn(
                buttonVariants({ variant: isActive ? 'outline' : 'ghost', size: 'sm' }),
                'border',
                isActive ? 'border-input' : 'border-transparent'
              )}>
              {link.title}
            </Link>
            {isScheduleLink && unconfirmedCount > 0 ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-2 -top-2 z-50 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground ring-2 ring-background">
                {unconfirmedCount > 99 ? '99+' : unconfirmedCount}
              </span>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
};

HeaderNav.displayName = 'HeaderNav';

export { HeaderNav };
