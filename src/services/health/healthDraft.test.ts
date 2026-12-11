import { describe, expect, it } from 'vitest';
import {
  draftFromRecord,
  healthInputFromDraft,
  isValiditySuggested,
  newHealthDraft,
  recurringCareEvent,
  validateHealthDraft,
  withSuggestedValidity,
  type HealthDraft,
} from './healthDraft';
import type { HealthRecordRow } from '@/types/db';

const base = (patch: Partial<HealthDraft> = {}): HealthDraft => ({
  ...newHealthDraft('2027-01-04'),
  title: 'Synthetic record',
  ...patch,
});

describe('validateHealthDraft', () => {
  it('accepts a minimal record', () => {
    expect(validateHealthDraft(base())).toEqual([]);
  });

  it('needs a title and a date', () => {
    expect(validateHealthDraft(base({ title: '  ', occurredOn: '' }))).toEqual(['title', 'date']);
  });

  it('refuses valid-until before the date', () => {
    expect(validateHealthDraft(base({ validUntil: '2027-01-01' }))).toEqual(['range']);
  });

  it('refuses both a person and a contact as performer', () => {
    expect(validateHealthDraft(base({ performedByPersonId: 'p', performedByContactId: 'c' }))).toEqual(['performer']);
  });

  it('needs a result on a soundness check', () => {
    expect(validateHealthDraft(base({ kind: 'soundness_check' }))).toEqual(['soundness']);
    expect(validateHealthDraft(base({ kind: 'soundness_check', soundnessStatus: 'sound' }))).toEqual([]);
  });

  it('accepts only https links', () => {
    expect(validateHealthDraft(base({ externalUrl: 'http://example.test/x' }))).toEqual(['url']);
    expect(validateHealthDraft(base({ externalUrl: 'https://example.test/x' }))).toEqual([]);
  });

  it('limits dose and product on medication', () => {
    expect(validateHealthDraft(base({ kind: 'medication', dose: 'x'.repeat(61), medicationProduct: 'y'.repeat(161) }))).toEqual([
      'dose',
      'product',
    ]);
  });

  it('checks the repeat only for recurring kinds', () => {
    expect(validateHealthDraft(base({ kind: 'farrier', repeatWeeks: '0' }))).toEqual(['repeat']);
    expect(validateHealthDraft(base({ kind: 'farrier', repeatWeeks: '6' }))).toEqual([]);
    expect(validateHealthDraft(base({ kind: 'note', repeatWeeks: 'abc' }))).toEqual([]);
  });
});

describe('healthInputFromDraft', () => {
  it('keeps medication fields only on medication', () => {
    const med = healthInputFromDraft(base({ kind: 'medication', medicationProduct: ' Product A ', dose: '5 ml', route: 'oral' }));
    expect(med).toMatchObject({ medication_product: 'Product A', dose: '5 ml', route: 'oral' });
    const note = healthInputFromDraft(base({ kind: 'note', medicationProduct: 'Product A', dose: '5 ml', route: 'oral' }));
    expect(note).toMatchObject({ medication_product: null, dose: null, route: null });
  });

  it('drops the leg when the horse is sound', () => {
    expect(healthInputFromDraft(base({ kind: 'soundness_check', soundnessStatus: 'sound', soundnessLeg: 'lf' }))).toMatchObject({
      soundness_status: 'sound',
      soundness_leg: null,
    });
    expect(healthInputFromDraft(base({ kind: 'soundness_check', soundnessStatus: 'lame', soundnessLeg: 'rh' }))).toMatchObject({
      soundness_status: 'lame',
      soundness_leg: 'rh',
    });
  });

  it('maps blanks to null and keeps planned (not done)', () => {
    expect(healthInputFromDraft(base({ body: '  ', done: false }))).toMatchObject({ body: null, valid_until: null, done: false });
  });
});

describe('suggested validity', () => {
  it('suggests six months for influenza until the user edits it', () => {
    const d = withSuggestedValidity(base({ kind: 'vaccination_influenza' }));
    expect(d.validUntil).toBe('2027-07-04');
    expect(isValiditySuggested(d)).toBe(true);
    const touched = withSuggestedValidity({ ...d, validUntil: '2027-05-01', validUntilTouched: true, occurredOn: '2027-02-01' });
    expect(touched.validUntil).toBe('2027-05-01');
  });

  it('clears the suggestion for a kind without an interval', () => {
    expect(withSuggestedValidity(base({ kind: 'vaccination_ehv', validUntil: '2027-07-04' })).validUntil).toBe('');
  });

  it('an existing record never gets a suggestion', () => {
    const row = { kind: 'vaccination_influenza', occurred_on: '2027-01-04', title: 't', body: null, valid_until: null } as HealthRecordRow;
    expect(withSuggestedValidity(draftFromRecord(row)).validUntil).toBe('');
  });
});

describe('recurringCareEvent', () => {
  it('plans farrier every 6 weeks, all-day in the horse zone', () => {
    const ev = recurringCareEvent(base({ kind: 'farrier', repeatWeeks: '6' }), { horseId: 'h', timeZone: 'America/Mexico_City' });
    expect(ev).toMatchObject({
      type: 'farrier',
      all_day: true,
      timezone: 'America/Mexico_City',
      horse_id: 'h',
      starts_at: '2027-01-04T06:00:00.000Z',
    });
    expect(ev?.recurrence_rule).toContain('INTERVAL=6');
  });

  it('is null without a repeat or for a non-recurring kind', () => {
    expect(recurringCareEvent(base({ kind: 'farrier' }), { horseId: 'h', timeZone: 'UTC' })).toBeNull();
    expect(recurringCareEvent(base({ kind: 'note', repeatWeeks: '6' }), { horseId: 'h', timeZone: 'UTC' })).toBeNull();
  });
});
