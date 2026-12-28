import { Matches, Members, Names, Training, Version } from '@/components';
import { QUERY_KEYS } from '@/constants';
import { useAuth } from '@/contexts';
import { Filter, useLiveData } from '@/hooks';
import {
  getDateByTimestamp,
  getDisplayedRole,
  getRoleFormValues,
  getUnconfirmedEventSummary,
  isCoachRole,
  updateAppBadge,
} from '@/lib';
import { Roles } from '@/types';
import { Timestamp } from 'firebase/firestore';
import { createContext, ReactNode, useContext, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useTodayStart } from '@/hooks/useTodayStart';

type Users = {
  customName: string | null;
  email: string;
  memberId: string | null;
  role: string | null;
  id: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isPlayingCoach?: boolean;
  modifiedAt: Timestamp | null;
  image?: string | null;
}[];

export type EnrichedUser = {
  id: string;
  memberId: string;
  email: string;
  names: string;
  role: Roles;
  baseRole: Roles;
  isPlayingCoach: boolean;
  isActive: boolean;
  isMember: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  modifiedAt: Timestamp;
  image?: string | null;
};

type SortedData = {
  teams: Names[];
  halls: Names[];
  members: Members[];
  training: Training[];
  ivl: Matches[];
  volleymania: Matches[];
  users: EnrichedUser[];
  version: { version: string; id: string } | undefined;
  loggedInUser: EnrichedUser | undefined;
  seasonsVolleymania: Names[];
  seasonsIvl: Names[];
};

type ContextProps = {
  isLoading: boolean;
  data: SortedData;
};

const defaultData: SortedData = {
  teams: [],
  halls: [],
  members: [],
  training: [],
  ivl: [],
  volleymania: [],
  users: [],
  version: undefined,
  loggedInUser: undefined,
  seasonsVolleymania: [],
  seasonsIvl: [],
};

const DataContext = createContext<ContextProps | undefined>(undefined);

const DataProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const isAuthenticated = !!user;
  const { pathname } = useLocation();
  const currentPath = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const isHomePage = currentPath === '/';
  const isMatchManagementPage = ['/dashboard/volleymania', '/dashboard/ivl'].includes(currentPath);
  const needsTeams = isHomePage || currentPath === '/dashboard/teams' || isMatchManagementPage;
  const needsHalls =
    isHomePage ||
    ['/dashboard/halls', '/dashboard/volleymania', '/dashboard/ivl', '/dashboard/training'].includes(currentPath);

  const todayStart = useTodayStart();

  const dateFilter: Filter[] = useMemo(
    () => [
      {
        field: 'dateTime',
        operator: '>=',
        value: todayStart,
      },
    ],
    [todayStart]
  );

  const { data: teams, loading: teamsLoading } = useLiveData<Names[]>(
    QUERY_KEYS.TEAMS,
    undefined,
    undefined,
    isAuthenticated && needsTeams,
    { retainDataWhenDisabled: isAuthenticated, cacheScope: user?.id }
  );
  const { data: halls, loading: hallsLoading } = useLiveData<Names[]>(
    QUERY_KEYS.HALLS,
    undefined,
    undefined,
    isAuthenticated && needsHalls,
    { retainDataWhenDisabled: isAuthenticated, cacheScope: user?.id }
  );
  const { data: members, loading: membersLoading } = useLiveData<Members[]>(
    QUERY_KEYS.MEMBERS,
    undefined,
    undefined,
    isAuthenticated
  );
  const { data: training, loading: trainingLoading } = useLiveData<Training[]>(
    QUERY_KEYS.TRAINING,
    undefined,
    dateFilter,
    isAuthenticated,
    { retainDataWhenDisabled: isAuthenticated, cacheScope: user?.id }
  );
  const { data: ivl, loading: ivlLoading } = useLiveData<Matches[]>(
    QUERY_KEYS.IVL,
    undefined,
    dateFilter,
    isAuthenticated,
    { retainDataWhenDisabled: isAuthenticated, cacheScope: user?.id }
  );
  const { data: volleymania, loading: volleymaniaLoading } = useLiveData<Matches[]>(
    QUERY_KEYS.VOLLEYMANIA,
    undefined,
    dateFilter,
    isAuthenticated,
    { retainDataWhenDisabled: isAuthenticated, cacheScope: user?.id }
  );
  const { data: users, loading: usersLoading } = useLiveData<Users>(
    QUERY_KEYS.USERS,
    undefined,
    undefined,
    isAuthenticated
  );
  const { data: version, loading: versionLoading } = useLiveData<Version[]>(
    QUERY_KEYS.VERSION,
    undefined,
    undefined,
    isAuthenticated
  );

  const enrichedUsers = useMemo(() => {
    if (!users?.length) return [];

    const memberMap = new Map((members ?? []).map((m) => [m.id, m]));

    return users.map((u) => {
      const member = memberMap.get(u.memberId!);
      const baseRole = (member?.role || u.role) as Roles;
      const roleValues = getRoleFormValues(baseRole, member?.isPlayingCoach ?? u.isPlayingCoach);

      return {
        id: u.id,
        memberId: u.memberId,
        email: u.email,
        names: member ? member.names : u.customName || '',
        role: getDisplayedRole(roleValues.role ?? baseRole, roleValues.isPlayingCoach) as Roles,
        baseRole: roleValues.role ?? baseRole,
        isPlayingCoach: roleValues.isPlayingCoach,
        isActive: member?.active || false,
        isMember: !!member,
        isAdmin: u.isAdmin,
        isSuperAdmin: u.isSuperAdmin,
        modifiedAt: u.modifiedAt,
        image: member?.image || null,
      } as EnrichedUser;
    });
  }, [users, members]);

  const loggedInUser = useMemo(() => {
    if (!enrichedUsers?.length) return undefined;

    return enrichedUsers?.find((enrichedUser) => enrichedUser.id === user?.id);
  }, [enrichedUsers, user]);

  const sortedData = useMemo(() => {
    return {
      teams: [...(teams ?? defaultData.teams)].sort((a, b) => a.name.localeCompare(b.name)),
      halls: [...(halls ?? defaultData.halls)].sort((a, b) => a.name.localeCompare(b.name)),
      members: [...(members ?? defaultData.members)].sort((a, b) => a.names.localeCompare(b.names)),
      training: [...(training ?? defaultData.training)].sort(
        (a, b) => getDateByTimestamp(a.dateTime).getTime() - getDateByTimestamp(b.dateTime).getTime()
      ),
      ivl: [...(ivl ?? defaultData.ivl)].sort(
        (a, b) => getDateByTimestamp(a.dateTime).getTime() - getDateByTimestamp(b.dateTime).getTime()
      ),
      volleymania: [...(volleymania ?? defaultData.volleymania)].sort(
        (a, b) => getDateByTimestamp(a.dateTime).getTime() - getDateByTimestamp(b.dateTime).getTime()
      ),
      users: [...enrichedUsers].sort((a, b) => a.names?.localeCompare(b.names)),
      version: version && version.length > 0 ? { id: version[0].id!, version: version[0].version } : undefined,
      loggedInUser,
      seasonsVolleymania: defaultData.seasonsVolleymania,
      seasonsIvl: defaultData.seasonsIvl,
    };
  }, [teams, halls, members, training, ivl, volleymania, enrichedUsers, version, loggedInUser]);

  const isLoading = [
    teamsLoading,
    hallsLoading,
    membersLoading,
    trainingLoading,
    ivlLoading,
    volleymaniaLoading,
    usersLoading,
    versionLoading,
  ].some(Boolean);

  const badgeUserId = !isLoading && loggedInUser?.isMember ? loggedInUser.id : undefined;
  const canVoteVolleyMania = !!loggedInUser && (loggedInUser.isActive || isCoachRole(loggedInUser.role));
  const unconfirmedEventCount = getUnconfirmedEventSummary(sortedData, badgeUserId, canVoteVolleyMania).totalCount;

  useEffect(() => {
    if (!isLoading) {
      void updateAppBadge(unconfirmedEventCount);
    }
  }, [isLoading, unconfirmedEventCount]);

  return <DataContext.Provider value={{ isLoading, data: sortedData }}>{children}</DataContext.Provider>;
};

const useData = (): ContextProps => {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
};

export { DataProvider, useData };
