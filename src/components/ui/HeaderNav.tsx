import { Link, useLocation } from 'react-router-dom';
import { buttonVariants } from '@/components';
import { cn } from '@/lib';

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

  return (
    <nav className="flex items-center gap-1">
      {LINKS.map((link) => {
        const isActive = location.pathname === link.url;

        return (
          <Link
            key={link.url}
            to={link.url}
            className={cn(
              buttonVariants({ variant: isActive ? 'outline' : 'ghost', size: 'sm' }),
              'border',
              isActive ? 'border-input' : 'border-transparent'
            )}>
            {link.title}
          </Link>
        );
      })}
    </nav>
  );
};

HeaderNav.displayName = 'HeaderNav';

export { HeaderNav };
