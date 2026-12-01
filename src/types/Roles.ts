export const PLAYER_ROLES = ['setter', 'receiver', 'opposite', 'blocker', 'libero'] as const;

export type PlayerRoles = (typeof PLAYER_ROLES)[number];

export const USER_ROLE_SELECTIONS = [...PLAYER_ROLES, 'coach', 'other'] as const;

export type UserRoleSelection = (typeof USER_ROLE_SELECTIONS)[number] | 'other';

export type Roles = PlayerRoles | 'coach' | 'other' | `playingCoach:${PlayerRoles}`;
