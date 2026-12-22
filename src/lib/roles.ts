import type { UserRole } from '@/types/db';
import { canDoDailyWork, canManageStable, isOwnerRole } from '@/services/auth/permissions';

/**
 * Centralised role -> capability mapping, derived from the MIRRORED app
 * permissions (`services/auth/permissions.ts`), so web and app can never
 * disagree about who may do what. The database (RLS) is the real gate; this is
 * defence-in-depth and UX clarity.
 *
 *   trainer = everything · staff = daily work (agenda outcome, health & care
 *   incl. medication, documents, session notes, imports) · owner = read-only,
 *   own horses only (RLS can_see_horse) · vet = read-only, every horse.
 */
export interface Capabilities {
  /** Daily work: agenda items + outcome, health & care, documents, session notes. */
  canEdit: boolean;
  /** Stable admin: horses, locations, contacts, owners, team. Trainer only. */
  canManage: boolean;
  /** Sees only some horses (owner: those linked to its owner-contact). */
  perHorseScoped: boolean;
  /** Can import an activity file (TCX/GPX/FIT) as a new session. */
  canImport: boolean;
  /** An owner account: calm "no horses linked yet" copy, never write affordances. */
  isOwner: boolean;
}

export function capabilitiesFor(role: UserRole | null | undefined): Capabilities {
  const daily = canDoDailyWork(role ?? null);
  return {
    canEdit: daily,
    canManage: canManageStable(role ?? null),
    perHorseScoped: isOwnerRole(role ?? null),
    canImport: daily,
    isOwner: isOwnerRole(role ?? null),
  };
}

export const ROLE_LABEL_KEYS: Readonly<Record<UserRole, string>> = {
  trainer: 'roles.trainer',
  staff: 'roles.staff',
  owner: 'roles.owner',
  vet: 'roles.vet',
};
