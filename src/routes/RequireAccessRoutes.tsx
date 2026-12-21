import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

type Props = { hasAccess?: boolean; children: ReactNode; redirectPath?: string };

const RequireAccessRoutes = ({ hasAccess, children, redirectPath = '/login' }: Props) => {
  const { search, hash } = useLocation();

  if (hasAccess) {
    return children;
  }

  const destination = hash.startsWith('#event-') ? { pathname: redirectPath, search, hash } : redirectPath;
  return <Navigate to={destination} replace />;
};

export { RequireAccessRoutes };
