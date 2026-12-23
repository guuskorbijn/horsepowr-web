import type { Supa } from '@/lib/supabase/types';
import type { SessionRow, TrainingType } from '@/types/db';
import { unwrap } from '@/data/errors';
import { normaliseDeviation } from '@/services/session/planDeviation';
import type { PlanDeviation, ReplacedBy } from '@/types/session';
import type { NotDoneReason } from '@/types/calendar';

/** Editable annotation fields on a session (WP9). Mirrors the existing columns;
 *  no schema change. `notes` is the free-text field alongside the structured ones. */
export interface SessionAnnotationInput {
  training_type: TrainingType | null;
  environment: string | null;
  location_name: string | null;
  physical_rating: number | null;
  mental_rating: number | null;
  injury_concern: boolean;
  injury_recovery: boolean;
  notes: string | null;
}

export const EMPTY_ANNOTATIONS: SessionAnnotationInput = {
  training_type: null,
  environment: null,
  location_name: null,
  physical_rating: null,
  mental_rating: null,
  injury_concern: false,
  injury_recovery: false,
  notes: null,
};

/** Reads the annotation fields off a session row. */
export function annotationsFromSession(session: SessionRow): SessionAnnotationInput {
  return {
    training_type: session.training_type,
    environment: session.environment,
    location_name: session.location_name,
    physical_rating: session.physical_rating,
    mental_rating: session.mental_rating,
    injury_concern: session.injury_concern,
    injury_recovery: session.injury_recovery,
    notes: session.notes,
  };
}

/**
 * Updates a session's annotation columns under RLS (trainer write only — owner/
 * vet are blocked by the policy). Returns the updated row. No schema change:
 * these are existing columns on `sessions`.
 */
export async function updateSessionAnnotations(
  supa: Supa,
  sessionId: string,
  input: SessionAnnotationInput,
): Promise<SessionRow> {
  const rows = unwrap(
    await supa.from('sessions').update(input).eq('id', sessionId).select('*'),
    'updateSessionAnnotations',
  );
  const updated = rows[0];
  if (!updated) {
    // RLS blocked the write (or the row vanished) — surface it, don't pretend success.
    throw new Error('Could not save annotations. You may not have edit access to this session.');
  }
  return updated;
}

/** v0.3 F8: how a PLANNED session compared to its plan. */
export interface PlanDeviationInput {
  plan_deviation: PlanDeviation | null;
  replaced_by: ReplacedBy | null;
  deviation_reason: NotDoneReason | null;
  deviation_note: string | null;
}

export function deviationFromSession(session: SessionRow): PlanDeviationInput {
  return {
    plan_deviation: session.plan_deviation ?? null,
    replaced_by: session.replaced_by ?? null,
    deviation_reason: session.deviation_reason ?? null,
    deviation_note: session.deviation_note ?? null,
  };
}

/**
 * Saves the deviation fields, normalised by the mirrored app rule (a reason
 * only when changed, `replaced_by` only when replaced, note ≤ 500). Daily
 * work: RLS lets trainer + staff write sessions.
 */
export async function updatePlanDeviation(
  supa: Supa,
  sessionId: string,
  input: PlanDeviationInput,
): Promise<void> {
  const rows = unwrap(
    await supa.from('sessions').update(normaliseDeviation(input)).eq('id', sessionId).select('id'),
    'updatePlanDeviation',
  );
  if (rows.length === 0) throw new Error('updatePlanDeviation: no row updated (no edit access?)');
}
