import {
  PERIOD_PRESETS,
  REPORT_KINDS,
  REPORT_STATUSES,
  periodRange,
  validPeriod,
  type PeriodPreset,
  type ReportFilters,
  type ReportKind,
  type ReportStatus,
} from '@/services/report/activityReport';

/**
 * PURE: the activity report's filters live in the URL (shareable, a plain GET
 * form, back button works). This reads them back, defaulting to last week.
 */

export interface ReportSearchParams {
  preset?: string;
  from?: string;
  to?: string;
  kind?: string;
  status?: string | string[];
  horse?: string | string[];
}

export interface ParsedReportParams {
  filters: ReportFilters;
  preset: PeriodPreset | null;
  /** False when from/to were given but not a valid period; the default is used then. */
  periodValid: boolean;
}

const list = (v: string | string[] | undefined): string[] =>
  (Array.isArray(v) ? v : v === undefined ? [] : [v]).flatMap((x) => x.split(',')).filter((x) => x !== '');

export function parseReportParams(params: ReportSearchParams, todayKey: string): ParsedReportParams {
  const preset = (PERIOD_PRESETS as readonly string[]).includes(params.preset ?? '') ? (params.preset as PeriodPreset) : null;
  let periodValid = true;
  let range = periodRange(preset ?? 'lastWeek', todayKey);
  if (preset === null && params.from !== undefined && params.to !== undefined) {
    if (validPeriod(params.from, params.to)) range = { fromKey: params.from, toKey: params.to };
    else periodValid = false;
  }
  const kind = (REPORT_KINDS as readonly string[]).includes(params.kind ?? '') ? (params.kind as ReportKind) : 'all';
  const statuses = new Set(list(params.status).filter((s): s is ReportStatus => (REPORT_STATUSES as readonly string[]).includes(s)));
  const horses = list(params.horse);
  return {
    filters: { ...range, kind, statuses, horseIds: horses.length === 0 ? null : new Set(horses) },
    preset: preset ?? (params.from === undefined && params.to === undefined ? 'lastWeek' : null),
    periodValid,
  };
}

/**
 * The mirrored report speaks the app's i18n keys; three differ on the web.
 * Maps them so the shared module stays untouched.
 */
export function webReportLabel(t: (key: string) => string): (key: string) => string {
  return (key) =>
    t(
      key
        .replace(/^calendar\.types\./, 'agenda.type.')
        .replace(/^planning\.notDone\.reason\./, 'planning.reason.'),
    );
}

export function reportFileName(fromKey: string, toKey: string): string {
  return `activity-report-${fromKey}-${toKey}.xlsx`;
}
