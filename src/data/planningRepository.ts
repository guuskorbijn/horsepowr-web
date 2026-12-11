import type { Supa } from '@/lib/supabase/types';
import { unwrap, unwrapMaybe } from '@/data/errors';
import type { ActivityType, Person } from '@/types/people';
import type { CalendarEventStatus, CalendarEventType, NotDoneReason } from '@/types/calendar';
import type { ActivityTypeRow, PersonRow } from '@/types/db';

/**
 * Planning-board reads and writes (people, activity types, agenda outcome).
 * Online and plain like the rest of the web agenda; RLS gates every write
 * (daily work: trainer + staff). Event updates are VERSION-GUARDED on
 * `updated_at`, so a second editor is told instead of silently overwritten.
 */

function toPerson(row: PersonRow): Person {
  return {
    id: row.id,
    org_id: row.org_id,
    display_name: row.display_name,
    initials: row.initials,
    role_hint: row.role_hint,
    profile_id: row.profile_id,
    active: row.active,
  };
}

function toActivityType(row: ActivityTypeRow): ActivityType {
  return {
    id: row.id,
    org_id: row.org_id,
    kind: row.kind,
    name: row.name,
    colour: row.colour,
    sort: row.sort,
    archived: row.archived,
  };
}

/** Every non-deleted person, inactive included (historic items keep initials). */
export async function listPeople(supa: Supa, orgId: string): Promise<Person[]> {
  const rows = unwrap<PersonRow[]>(
    await supa.from('people').select('*').eq('org_id', orgId).is('deleted_at', null).order('display_name'),
    'listPeople',
  );
  return rows.map(toPerson);
}

/** Every activity type, archived included (historic items keep their label). */
export async function listActivityTypes(supa: Supa, orgId: string): Promise<ActivityType[]> {
  const rows = unwrap<ActivityTypeRow[]>(
    await supa.from('activity_types').select('*').eq('org_id', orgId).order('sort').order('name'),
    'listActivityTypes',
  );
  return rows.map(toActivityType);
}

/** Columns the board may change on an event or an occurrence override. */
export interface PlanPatch {
  starts_at?: string;
  ends_at?: string | null;
  horse_id?: string | null;
  assignee_person_id?: string | null;
  status?: CalendarEventStatus;
  not_done_reason?: NotDoneReason | null;
  not_done_note?: string | null;
}

/**
 * Updates an event only if it still carries `expectedUpdatedAt`. Returns
 * 'conflict' when another editor changed it in between (or it is gone).
 */
export async function patchEventGuarded(
  supa: Supa,
  id: string,
  patch: PlanPatch,
  expectedUpdatedAt: string,
): Promise<'ok' | 'conflict'> {
  const row = unwrapMaybe<{ id: string }>(
    await supa
      .from('calendar_events')
      .update(patch as never)
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .is('deleted_at', null)
      .select('id')
      .maybeSingle(),
    'patchEventGuarded',
  );
  return row === null ? 'conflict' : 'ok';
}

/**
 * Writes one occurrence's deviation (status, person, times). An upsert keyed
 * on (event_id, original_start): only the given columns change, the series
 * stays as it is. The horse cannot be changed per occurrence.
 */
export async function patchOccurrence(
  supa: Supa,
  eventId: string,
  originalStart: string,
  patch: Omit<PlanPatch, 'horse_id'>,
): Promise<void> {
  unwrap<{ id: string }>(
    await supa
      .from('calendar_event_overrides')
      .upsert({ event_id: eventId, original_start: originalStart, ...patch } as never, {
        onConflict: 'event_id,original_start',
      })
      .select('id')
      .single(),
    'patchOccurrence',
  );
}

/** Who last changed an event, for the conflict notice. */
export async function getEventEditor(supa: Supa, id: string): Promise<string | null> {
  const row = unwrapMaybe<{ updated_by: string | null }>(
    await supa.from('calendar_events').select('updated_by').eq('id', id).maybeSingle(),
    'getEventEditor',
  );
  return row?.updated_by ?? null;
}

/** A new agenda item from the board (quick add or week copy). */
export interface PlanItemInsert {
  type: CalendarEventType;
  title: string;
  notes: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  timezone: string;
  horse_id: string | null;
  location_id: string | null;
  assignee_id: string | null;
  assignee_person_id: string | null;
  activity_type_id: string | null;
  training_type: string | null;
  targets: unknown;
}

/** Inserts items with client-generated ids (idempotency key, like mobile). */
export async function insertPlanItems(
  supa: Supa,
  items: readonly PlanItemInsert[],
  ctx: { orgId: string; userId: string },
): Promise<number> {
  if (items.length === 0) return 0;
  const rows = items.map((item) => ({
    ...item,
    id: crypto.randomUUID(),
    org_id: ctx.orgId,
    created_by: ctx.userId,
    status: 'planned' satisfies CalendarEventStatus,
    recurrence_rule: null,
  }));
  const inserted = unwrap<Array<{ id: string }>>(
    await supa.from('calendar_events').insert(rows as never).select('id'),
    'insertPlanItems',
  );
  return inserted.length;
}
