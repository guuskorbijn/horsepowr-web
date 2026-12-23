import type { Supa } from '@/lib/supabase/types';
import { listEventsInWindow, listOverrides } from '@/data/calendarRepository';
import { listHorses } from '@/data/horseRepository';
import { listActivityTypes, listPeople } from '@/data/planningRepository';
import { listHealthRecordsInRange } from '@/data/healthRecordRepository';
import { listContacts } from '@/data/contactRepository';
import { queryOccurrences } from '@/services/calendar/occurrenceQuery';
import { buildActivityReport, reportTable, type ActivityReport, type ReportFilters, type ReportTable } from '@/services/report/activityReport';
import { addCivilDays, parseCivilDayKey } from '@/services/time/civilDate';
import { zonedCivilToUtcIso } from '@/services/time/timezone';
import { log } from '@/lib/log';

/**
 * Reads what one activity report needs — one window read of the agenda (+
 * overrides, expanded locally), the health records in the period, and the
 * names — and builds it with the mirrored report module. RLS scopes every
 * read, so an owner's report only has its own horses.
 */

export interface ReportPayload {
  horses: Array<{ id: string; name: string }>;
  report: Pick<ActivityReport, 'totals' | 'horseCount'> & { rowCount: number };
  table: ReportTable;
  /** The rows themselves (the F25 horse calendar draws them). */
  rows: ActivityReport['rows'];
}

export async function loadActivityReport(
  supa: Supa,
  request: {
    orgId: string;
    filters: ReportFilters;
    readerTimeZone: string;
    label: (key: string) => string;
    formatDay: (dayKey: string) => string;
  },
): Promise<ReportPayload> {
  const { filters } = request;
  const from = parseCivilDayKey(filters.fromKey);
  const to = parseCivilDayKey(filters.toKey);
  if (!from || !to) throw new Error('report: invalid period');
  // Padded a day each side: an item's own zone decides its day, not the reader's.
  const startUtc = zonedCivilToUtcIso(addCivilDays(from, -1), request.readerTimeZone);
  const endUtc = zonedCivilToUtcIso(addCivilDays(to, 2), request.readerTimeZone);

  const wantHealth = filters.kind !== 'training';
  const [events, horses, people, activityTypes, contacts, health] = await Promise.all([
    // Always read: vet/farrier agenda visits belong to the health half too.
    listEventsInWindow(supa, { orgId: request.orgId, startUtc, endUtc }),
    listHorses(supa, request.orgId),
    listPeople(supa, request.orgId),
    listActivityTypes(supa, request.orgId),
    listContacts(supa, request.orgId),
    wantHealth ? listHealthRecordsInRange(supa, request.orgId, filters.fromKey, filters.toKey) : Promise.resolve([]),
  ]);
  const overrides = await listOverrides(supa, events.map((e) => e.id));
  const expanded = queryOccurrences(events, overrides, { rangeStartUtc: startUtc, rangeEndUtc: endUtc, includeCancelled: true });
  if (expanded.truncatedEventIds.length > 0 || expanded.unparseableRuleEventIds.length > 0) {
    log.warn('report: some series could not be fully expanded', {
      truncated: expanded.truncatedEventIds,
      unparseable: expanded.unparseableRuleEventIds,
    });
  }

  const horseList = horses.map((h) => ({ id: h.id, name: h.name })).sort((a, b) => a.name.localeCompare(b.name));
  const report = buildActivityReport({
    filters,
    horses: horseList,
    occurrences: expanded.occurrences,
    healthRecords: health,
    people,
    activityTypes,
    contacts,
    label: request.label,
  });
  return {
    horses: horseList,
    report: { totals: report.totals, horseCount: report.horseCount, rowCount: report.rows.length },
    table: reportTable(report, request.label, request.formatDay),
    rows: report.rows,
  };
}
