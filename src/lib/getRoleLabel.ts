import { PLAYER_ROLES, PlayerRoles, Roles } from '@/types';

const ROLES: Record<PlayerRoles | 'coach' | 'other', string> = {
  setter: 'Разпределител',
  receiver: 'Посрещач',
  opposite: 'Диагонал',
  blocker: 'Блокировач',
  libero: 'Либеро',
  coach: 'Треньор',
  other: '?',
};

export const isPlayerRole = (role: string): role is PlayerRoles =>
  PLAYER_ROLES.some((playerRole) => playerRole === role);

export const getRoleLabel = (role: Roles) => {
  if (role === 'coach' || role === 'other' || isPlayerRole(role)) {
    return ROLES[role];
  }

  const position = role.slice('playingCoach:'.length);
  return `Треньор/${isPlayerRole(position) ? ROLES[position] : '?'}`;
};

export const isCoachRole = (role: Roles | null | undefined) =>
  role === 'coach' || (typeof role === 'string' && role.startsWith('playingCoach:'));

export const isCoachRoleLabel = (role: string) => role === 'Треньор' || role.startsWith('Треньор/');

export const getRoleFormValues = (role: Roles | null | undefined, isPlayingCoach = false) => {
  if (role?.startsWith('playingCoach:')) {
    const position = role.slice('playingCoach:'.length);
    if (isPlayerRole(position)) {
      return { role: position, isPlayingCoach: true };
    }
  }

  if (role === 'coach') {
    return { role, isPlayingCoach: false };
  }

  if (role && isPlayerRole(role)) {
    return { role, isPlayingCoach };
  }

  if (role === 'other') {
    return { role, isPlayingCoach: false };
  }

  return { role: undefined, isPlayingCoach: false };
};

export const getDisplayedRole = (role: Roles | null, isPlayingCoach = false): Roles | null => {
  if (role?.startsWith('playingCoach:')) return role;
  return isPlayingCoach && role && isPlayerRole(role) ? `playingCoach:${role}` : role;
};
