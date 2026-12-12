import type { UserRole } from '@/types/db';

/**
 * Centralised role -> capability mapping. This is the ONE place that maps a
 * role to what UI affordances it gets, so the future `analyst` role is a
 * one-line addition here (see CLAUDE.md / OVERNIGHT report), not a refactor
 * scattered across components.
 *
 * These mirror the existing Supabase RLS (the database is the real gate):
 *   trainer = full create/edit · owner = read-all · vet = read filtered per horse.
 * The UI gating below is defence-in-depth and UX clarity — RLS still enforces.
 */
export interface Capabilities {
  /** Can create/edit horses, locations, and session annotations. */
  canEdit: boolean;
  /** Can manage org setup (horses/locations CRUD, view team). */
  canManage: boolean;
  /** Sees only horses they're assigned to (vet). */
  perHorseScoped: boolean;
  /** Can import an activity file (TCX/GPX/FIT) as a new session. RLS: trainer-only writes. */
  canImport: boolean;
}

const CAPABILITIES: Readonly<Record<UserRole, Capabilities>> = {
  trainer: { canEdit: true, canManage: true, perHorseScoped: false, canImport: true },
  staff: { canEdit: true, canManage: false, perHorseScoped: false, canImport: false },
  owner: { canEdit: false, canManage: false, perHorseScoped: false, canImport: false },
  vet: { canEdit: false, canManage: false, perHorseScoped: true, canImport: false },
  // FUTURE: add `analyst: { ... }` here once the role exists in the DB. No other
  // file should need to change. Until then the analyst logs in as trainer/owner.
};

export function capabilitiesFor(role: UserRole): Capabilities {
  // An unknown future role reads as read-only rather than crashing the shell.
  return CAPABILITIES[role] ?? CAPABILITIES.vet;
}

export const ROLE_LABELS: Readonly<Record<UserRole, string>> = {
  trainer: 'Trainer',
  staff: 'Staff',
  owner: 'Owner',
  vet: 'Vet',
};
