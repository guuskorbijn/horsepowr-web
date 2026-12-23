import { describe, expect, it } from 'vitest';
import { parseReportParams, reportFileName, webReportLabel } from './reportParams';

const TODAY = '2027-01-13'; // a Wednesday

describe('parseReportParams', () => {
  it('defaults to last week, everything, all horses', () => {
    const p = parseReportParams({}, TODAY);
    expect(p.filters).toMatchObject({ fromKey: '2027-01-04', toKey: '2027-01-10', kind: 'all', horseIds: null });
    expect(p.filters.statuses.size).toBe(0);
    expect(p.preset).toBe('lastWeek');
  });

  it('reads a preset, kind, statuses and horses', () => {
    const p = parseReportParams({ preset: 'thisMonth', kind: 'health', status: ['done', 'bogus'], horse: 'a,b' }, TODAY);
    expect(p.filters).toMatchObject({ fromKey: '2027-01-01', toKey: '2027-01-31', kind: 'health' });
    expect([...p.filters.statuses]).toEqual(['done']);
    expect([...(p.filters.horseIds ?? [])]).toEqual(['a', 'b']);
  });

  it('takes a custom period and refuses one over a year or reversed', () => {
    expect(parseReportParams({ from: '2026-12-01', to: '2026-12-31' }, TODAY).filters.fromKey).toBe('2026-12-01');
    const bad = parseReportParams({ from: '2027-01-10', to: '2027-01-01' }, TODAY);
    expect(bad.periodValid).toBe(false);
    expect(bad.filters.fromKey).toBe('2027-01-04');
    expect(parseReportParams({ from: '2025-01-01', to: '2026-12-31' }, TODAY).periodValid).toBe(false);
  });
});

describe('webReportLabel', () => {
  it('maps the app keys that differ on the web', () => {
    const seen: string[] = [];
    const label = webReportLabel((k) => (seen.push(k), k));
    label('calendar.types.vet');
    label('planning.notDone.reason.ground');
    label('health.kind.farrier');
    expect(seen).toEqual(['agenda.type.vet', 'planning.reason.ground', 'health.kind.farrier']);
  });
});

it('names the export file by period', () => {
  expect(reportFileName('2027-01-04', '2027-01-10')).toBe('activity-report-2027-01-04-2027-01-10.xlsx');
});
