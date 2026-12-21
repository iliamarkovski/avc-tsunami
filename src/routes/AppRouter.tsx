import {
  HomePage,
  Layout,
  ActiveMembersPage,
  LoginPage,
  DashboardNavPage,
  NamesPage,
  MembersPage,
  TrainingPage,
  MatchesPage,
  UsersPage,
  VersionPage,
  ProfilePage,
  NewPasswordPage,
  LoginLayout,
  AttendancesPage,
} from '@/components';
import { QUERY_KEYS } from '@/constants';
import { DataProvider, useAuth, useTheme } from '@/contexts';
import { RequireAccessRoutes } from '@/routes';
import { Helmet } from 'react-helmet-async';
import { createBrowserRouter, Outlet, RouterProvider } from 'react-router-dom';
import { ReactNode } from 'react';
import { usePushNotificationNavigation } from '@/hooks/usePushNotificationNavigation';

type AccessLevel = 'guest' | 'authenticated' | 'admin' | 'superAdmin';

const AppRouteAccess = ({
  accessLevel,
  children,
  redirectPath,
}: {
  accessLevel: AccessLevel;
  children: ReactNode;
  redirectPath?: string;
}) => {
  const { user } = useAuth();
  const hasAccess = {
    guest: !user,
    authenticated: !!user,
    admin: !!user?.isAdmin,
    superAdmin: !!user?.isSuperAdmin,
  }[accessLevel];

  return (
    <RequireAccessRoutes hasAccess={hasAccess} redirectPath={redirectPath}>
      {children}
    </RequireAccessRoutes>
  );
};

const DataProviderLayout = () => {
  usePushNotificationNavigation();

  return (
    <DataProvider>
      <Outlet />
    </DataProvider>
  );
};

const router = createBrowserRouter([
  {
    element: <DataProviderLayout />,
    children: [
    {
      element: <LoginLayout />,
      children: [
        {
          path: '/login',
          element: (
            <AppRouteAccess accessLevel="guest" redirectPath="/">
              <Outlet />
            </AppRouteAccess>
          ),
          children: [
            {
              index: true,
              element: <LoginPage />,
            },
          ],
        },
        {
          path: '/new-password',
          element: (
            <AppRouteAccess accessLevel="guest" redirectPath="/">
              <Outlet />
            </AppRouteAccess>
          ),
          children: [
            {
              index: true,
              element: <NewPasswordPage />,
            },
          ],
        },
      ],
    },

    {
      element: <Layout />,
      children: [
        {
          path: '/',
          element: (
            <AppRouteAccess accessLevel="authenticated">
              <Outlet />
            </AppRouteAccess>
          ),
          children: [
            {
              index: true,
              element: <HomePage />,
            },
          ],
        },
        {
          path: '/team',
          element: (
            <AppRouteAccess accessLevel="authenticated">
              <Outlet />
            </AppRouteAccess>
          ),
          children: [
            {
              index: true,
              element: <ActiveMembersPage />,
            },
          ],
        },
        {
          path: '/profile',
          element: (
            <AppRouteAccess accessLevel="authenticated">
              <Outlet />
            </AppRouteAccess>
          ),
          children: [
            {
              index: true,
              element: <ProfilePage />,
            },
          ],
        },
        {
          path: '/dashboard',
          element: (
            <AppRouteAccess accessLevel="admin">
              <Outlet />
            </AppRouteAccess>
          ),
          children: [
            {
              index: true,
              element: <DashboardNavPage />,
            },
            {
              path: 'teams',
              element: <Outlet />,
              children: [
                {
                  index: true,
                  element: (
                    <NamesPage
                      queryKey={QUERY_KEYS.TEAMS}
                      title="Всички отбори"
                      addTitle="Добави нов"
                      editTitle="Редактиране на отбор"
                      addMessage="Отборът е добавен успешно."
                      editMessage="Отборът е редактиран успешно."
                      deleteMessage="Отборът е изтрит успешно."
                    />
                  ),
                },
              ],
            },
            {
              path: 'volleymania',
              element: <Outlet />,
              children: [
                {
                  index: true,
                  element: (
                    <MatchesPage
                      queryKey={QUERY_KEYS.VOLLEYMANIA}
                      title="Срещи от Volley Mania"
                      addTitle="Добави нова"
                      editTitle="Редактиране на среща"
                    />
                  ),
                },
              ],
            },
            {
              path: 'ivl',
              element: <Outlet />,
              children: [
                {
                  index: true,
                  element: (
                    <MatchesPage
                      queryKey={QUERY_KEYS.IVL}
                      title="Срещи от IVL"
                      addTitle="Добави нова"
                      editTitle="Редактиране на среща"
                    />
                  ),
                },
              ],
            },
            {
              path: 'training',
              element: <Outlet />,
              children: [
                {
                  index: true,
                  element: (
                    <TrainingPage title="Тренировки" addTitle="Добави нова" editTitle="Редактиране на тренировка" />
                  ),
                },
              ],
            },
            {
              path: 'halls',
              element: <Outlet />,
              children: [
                {
                  index: true,
                  element: (
                    <NamesPage
                      queryKey={QUERY_KEYS.HALLS}
                      title="Всички зали"
                      addTitle="Добави нова"
                      editTitle="Редактиране на зала"
                      addMessage="Залата е добавена успешно."
                      editMessage="Залата е редактирана успешно."
                      deleteMessage="Залата е изтрита успешно."
                    />
                  ),
                },
              ],
            },
            {
              path: 'members',
              element: <Outlet />,
              children: [
                {
                  index: true,
                  element: (
                    <MembersPage title="Състезатели" addTitle="Добави нов" editTitle="Редактиране на състезател" />
                  ),
                },
              ],
            },
            {
              path: 'users',
              element: (
                <AppRouteAccess accessLevel="superAdmin">
                  <Outlet />
                </AppRouteAccess>
              ),
              children: [
                {
                  index: true,
                  element: <UsersPage title="Потребители" editTitle="Редактиране на потребител" />,
                },
              ],
            },
            {
              path: 'version',
              element: (
                <AppRouteAccess accessLevel="superAdmin">
                  <Outlet />
                </AppRouteAccess>
              ),
              children: [
                {
                  index: true,
                  element: (
                    <VersionPage title="Версия" addTitle="Добави версия" editTitle="Актуализиране на версията" />
                  ),
                },
              ],
            },
          ],
        },
        {
          path: '/Attendances',
          element: (
            <AppRouteAccess accessLevel="admin">
              <Outlet />
            </AppRouteAccess>
          ),
          children: [
            {
              index: true,
              element: <AttendancesPage />,
            },
          ],
        },
        {
          path: '*',
          element: <p>Грешка 404 - Страницата не е намерена</p>,
        },
      ],
    },
    ],
  },
]);

const AppRouter = () => {
  const { theme } = useTheme();

  return (
    <>
      <Helmet>
        <meta name="theme-color" content={theme === 'light' ? '#ffffff' : '#020817'} />
      </Helmet>
      <RouterProvider router={router} />
    </>
  );
};

export { AppRouter };
