import type { CalendarEventType } from '@/types/calendar';
import type { TrainingTargets } from '@/services/calendar/trainingTargets';

/**
 * The create-input shape of the mobile app's calendarService, which is NOT
 * mirrored (it owns the offline outbox). Mirrored pure modules (weekCopy)
 * import this type through a rewrite in scripts/vendor-mirror.mjs; keep the
 * fields identical to horsepowr/src/services/calendar/calendarService.ts.
 */
export interface CreateEventInput {
  type: CalendarEventType;
  title: string;
  /** UTC ISO. */
  startsAt: string;
  /** UTC ISO, or null for an open-ended item. */
  endsAt?: string | null;
  allDay?: boolean;
  /** IANA zone. */
  timeZone: string;
  horseId?: string | null;
  locationId?: string | null;
  assigneeId?: string | null;
  assigneePersonId?: string | null;
  activityTypeId?: string | null;
  notes?: string | null;
  targets?: TrainingTargets | null;
  trainingType?: string | null;
  recurrenceRule?: string | null;
}
