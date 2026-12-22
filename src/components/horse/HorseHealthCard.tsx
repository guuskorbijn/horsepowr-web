'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Input, Field } from '@/components/ui/Input';
import { Select, Textarea, Toggle } from '@/components/ui/FormControls';
import { EmojiTile } from '@/components/ui/EmojiTile';
import { StatusPill } from '@/components/ui/StatusPill';
import { getBrowserSupabase } from '@/lib/supabase/browser';
import {
  createHealthRecord,
  softDeleteHealthRecord,
  updateHealthRecord,
} from '@/data/healthRecordRepository';
import { createEvent } from '@/data/calendarRepository';
import { useTranslation } from '@/i18n/LocaleProvider';
import { formatCalendarDate } from '@/services/format';
import { expiringRecords } from '@/services/health/healthReminders';
import { reminderEventInput, REMINDER_LEAD_DAYS } from '@/services/health/healthReminderEvent';
import { groupOfKind, groupsPresent, recurringCareType, type HealthGroup } from '@/services/health/healthTimeline';
import {
  draftFromRecord,
  healthInputFromDraft,
  isValiditySuggested,
  newHealthDraft,
  recurringCareEvent,
  validateHealthDraft,
  withSuggestedValidity,
  type HealthDraft,
  type HealthDraftProblem,
} from '@/services/health/healthDraft';
import type { ContactRow, HealthRecordRow } from '@/types/db';
import {
  ALL_HEALTH_RECORD_KINDS,
  MEDICATION_ROUTES,
  SOUNDNESS_LEGS,
  SOUNDNESS_STATUSES,
  type HealthRecordKind,
  type MedicationRoute,
  type SoundnessLeg,
  type SoundnessStatus,
} from '@/types/health';
import type { Person } from '@/types/people';
import { log } from '@/lib/log';

/**
 * Health notes for one horse: what the stable wants to remember, written by
 * the stable and shown exactly as written. A vaccination can carry an expiry;
 * when it is close, the record is marked here, on the dashboard and on the
 * phone — dates only, never advice.
 */

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The first problem per field, as the message shown under it. */
const PROBLEM_KEY: Readonly<Record<HealthDraftProblem, string>> = {
  title: 'health.form.errorTitle',
  date: 'health.form.errorDate',
  validUntil: 'health.form.errorDate',
  range: 'health.errorRange',
  dose: 'health.form.errorTooLong',
  product: 'health.form.errorTooLong',
  performer: 'health.form.errorPerformer',
  soundness: 'health.soundness.errorStatus',
  url: 'health.soundness.errorUrl',
  repeat: 'health.form.errorRepeat',
};

export function HorseHealthCard({
  horseId,
  horseName,
  orgId,
  userId,
  canEdit,
  records,
  people = [],
  contacts = [],
  timeZone: horseZone = null,
}: {
  horseId: string;
  horseName: string;
  orgId: string;
  userId: string;
  canEdit: boolean;
  records: readonly HealthRecordRow[];
  /** Stable people who can be "done by". */
  people?: readonly Person[];
  /** Outside contacts (vet, farrier, …) who can be "done by". */
  contacts?: readonly ContactRow[];
  /**
   * The horse's location zone: recurring care and reminders are planned in it.
   * Null (no location / no zone) falls back to this browser's zone.
   */
  timeZone?: string | null;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [editing, setEditing] = useState<HealthRecordRow | 'new' | null>(null);
  const [draft, setDraft] = useState<HealthDraft>(() => newHealthDraft(todayKey()));
  const [group, setGroup] = useState<HealthGroup>('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reminders = new Map(expiringRecords(records, todayKey()).map((r) => [r.recordId, r]));
  const groups = useMemo(() => groupsPresent(records), [records]);
  const activeGroup: HealthGroup = groups.includes(group) ? group : 'all';
  const visible = activeGroup === 'all' ? records : records.filter((r) => groupOfKind(r.kind) === activeGroup);
  const personName = new Map(people.map((p) => [p.id, p.display_name]));
  const contactName = new Map(contacts.map((c) => [c.id, c.name]));

  const open = (record: HealthRecordRow | null): void => {
    setDraft(record === null ? withSuggestedValidity(newHealthDraft(todayKey())) : draftFromRecord(record));
    setError(null);
    setEditing(record ?? 'new');
  };

  const problems = validateHealthDraft(draft);
  const problemFor = (...keys: HealthDraftProblem[]): string | undefined => {
    const hit = problems.find((p) => keys.includes(p));
    return hit === undefined ? undefined : t(PROBLEM_KEY[hit]);
  };
  // Title/date are required, but only nag once the user has typed something.
  const visibleProblem = (...keys: HealthDraftProblem[]): string | undefined =>
    draft.title === '' && keys.includes('title') ? undefined : problemFor(...keys);
  const invalid = problems.length > 0;
  const recurring = editing === 'new' && recurringCareType(draft.kind) !== null;

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (invalid || editing === null) return;
    const timeZone = horseZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    setBusy(true);
    setError(null);
    const input = healthInputFromDraft(draft);
    try {
      const supa = getBrowserSupabase();
      if (editing === 'new') await createHealthRecord(supa, { orgId, userId, horseId }, input);
      else await updateHealthRecord(supa, editing.id, input);
      // The reminder goes through the agenda, so assignment, push and the
      // phone's offline copy all work for it without a second mechanism.
      if (draft.addReminder && input.valid_until !== null) {
        await createEvent(
          supa,
          reminderEventInput({
            horseId,
            horseName,
            title: input.title,
            validUntil: input.valid_until,
            timeZone,
            titleTemplate: t('health.reminderEventTitle'),
          }),
          { orgId, userId },
        );
      }
      const repeat = editing === 'new' ? recurringCareEvent(draft, { horseId, timeZone }) : null;
      if (repeat !== null) await createEvent(supa, repeat, { orgId, userId });
      setEditing(null);
      router.refresh();
    } catch (err) {
      log.error('health: save failed', { error: err instanceof Error ? err.message : String(err) });
      setError(t('health.errorSave'));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(): Promise<void> {
    if (editing === null || editing === 'new') return;
    setBusy(true);
    try {
      await softDeleteHealthRecord(getBrowserSupabase(), editing.id);
      setEditing(null);
      router.refresh();
    } catch (err) {
      log.error('health: delete failed', { error: err instanceof Error ? err.message : String(err) });
      setError(t('health.errorSave'));
    } finally {
      setBusy(false);
    }
  }

  const set = (patch: Partial<HealthDraft>): void => setDraft({ ...draft, ...patch });
  // Kind and date re-suggest "valid until" until the user sets it themselves.
  const setSuggesting = (patch: Partial<HealthDraft>): void => setDraft(withSuggestedValidity({ ...draft, ...patch }));

  return (
    <Card>
      <CardHeader
        title={t('health.title')}
        subtitle={t('health.subtitle')}
        action={
          canEdit ? (
            <Button size="sm" variant="secondary" onClick={() => open(null)}>
              <Plus size={14} /> {t('health.add')}
            </Button>
          ) : undefined
        }
      />
      <CardBody>
        {groups.length > 2 ? (
          <div className="mb-3 max-w-xs">
            <Field label={t('health.form.filter')} htmlFor="health-group">
              <Select id="health-group" value={activeGroup} onChange={(e) => setGroup(e.target.value as HealthGroup)}>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {t(`health.group.${g}`)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        ) : null}
        {records.length === 0 ? (
          <p className="text-[14px] text-text-secondary">{t('health.empty')}</p>
        ) : (
          <ul className="divide-y divide-line" data-testid="health-list">
            {visible.map((record) => {
              const reminder = reminders.get(record.id);
              const performer =
                (record.performed_by_person_id ? personName.get(record.performed_by_person_id) : undefined) ??
                (record.performed_by_contact_id ? contactName.get(record.performed_by_contact_id) : undefined);
              const medication = [
                record.medication_product,
                record.dose,
                record.route ? t(`health.route.${record.route}`) : null,
              ].filter((v): v is string => typeof v === 'string' && v !== '');
              return (
                <li key={record.id}>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => open(record)}
                    className="flex w-full items-center gap-3 rounded-md px-1 py-2.5 text-left enabled:hover:bg-surface-muted"
                  >
                    <EmojiTile
                      kind={record.kind}
                      tone={reminder === undefined ? 'neutral' : reminder.state === 'expired' ? 'danger' : 'warning'}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-medium text-text-primary">{record.title}</span>
                      <span className="block text-[12px] text-text-secondary">
                        {t(`health.kind.${record.kind}`)} · {formatCalendarDate(record.occurred_on)}
                        {record.soundness_status ? ` · ${t(`health.soundness.status.${record.soundness_status}`)}` : ''}
                        {record.soundness_leg ? ` (${t(`health.soundness.leg.${record.soundness_leg}`)})` : ''}
                        {performer !== undefined ? ` · ${performer}` : ''}
                        {record.valid_until !== null
                          ? ` · ${t('health.validUntil')} ${formatCalendarDate(record.valid_until)}`
                          : ''}
                      </span>
                      {medication.length > 0 ? (
                        <span className="block text-[12px] text-text-secondary">{medication.join(' · ')}</span>
                      ) : null}
                      {record.body !== null ? (
                        <span className="mt-0.5 block whitespace-pre-line text-[13px] text-text-secondary">
                          {record.body}
                        </span>
                      ) : null}
                    </span>
                    {record.done === false ? <StatusPill tone="muted">{t('health.form.planned')}</StatusPill> : null}
                    {reminder !== undefined ? (
                      <StatusPill tone={reminder.state === 'expired' ? 'danger' : 'warning'}>
                        {reminder.state === 'expired'
                          ? t('health.expired')
                          : t('health.expiresIn').replace('{days}', String(reminder.daysLeft))}
                      </StatusPill>
                    ) : null}
                  </button>
                  {record.external_url ? (
                    <a
                      href={record.external_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mb-2 ml-27 inline-block text-[12px] text-primary hover:underline"
                    >
                      {t('health.soundness.openLink')}
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </CardBody>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? t('health.addTitle') : t('health.editTitle')}
      >
        <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('health.kindLabel')} htmlFor="health-kind">
              <Select
                id="health-kind"
                value={draft.kind}
                onChange={(e) => setSuggesting({ kind: e.target.value as HealthRecordKind })}
              >
                {ALL_HEALTH_RECORD_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t(`health.kind.${kind}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('health.dateLabel')} htmlFor="health-date" hint={problemFor('date')}>
              <Input
                id="health-date"
                type="date"
                value={draft.occurredOn}
                onChange={(e) => setSuggesting({ occurredOn: e.target.value })}
              />
            </Field>
          </div>
          <Field label={t('health.titleLabel')} htmlFor="health-title" hint={visibleProblem('title')}>
            <Input
              id="health-title"
              placeholder={t('health.titlePlaceholder')}
              value={draft.title}
              onChange={(e) => set({ title: e.target.value })}
            />
          </Field>

          {draft.kind === 'medication' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label={t('health.form.product')} htmlFor="health-product" hint={problemFor('product')}>
                <Input id="health-product" value={draft.medicationProduct} onChange={(e) => set({ medicationProduct: e.target.value })} />
              </Field>
              <Field label={t('health.form.dose')} htmlFor="health-dose" hint={problemFor('dose') ?? t('health.form.doseHint')}>
                <Input id="health-dose" value={draft.dose} onChange={(e) => set({ dose: e.target.value })} />
              </Field>
              <Field label={t('health.form.route')} htmlFor="health-route">
                <Select id="health-route" value={draft.route} onChange={(e) => set({ route: e.target.value as MedicationRoute | '' })}>
                  <option value="">{t('health.form.none')}</option>
                  {MEDICATION_ROUTES.map((r) => (
                    <option key={r} value={r}>
                      {t(`health.route.${r}`)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          ) : null}

          {draft.kind === 'soundness_check' ? (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label={t('health.soundness.statusLabel')} htmlFor="health-soundness" hint={problemFor('soundness')}>
                  <Select
                    id="health-soundness"
                    value={draft.soundnessStatus}
                    onChange={(e) => set({ soundnessStatus: e.target.value as SoundnessStatus | '' })}
                  >
                    <option value="">{t('health.form.none')}</option>
                    {SOUNDNESS_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {t(`health.soundness.status.${s}`)}
                      </option>
                    ))}
                  </Select>
                </Field>
                {draft.soundnessStatus !== '' && draft.soundnessStatus !== 'sound' ? (
                  <Field label={t('health.soundness.legLabel')} htmlFor="health-leg">
                    <Select id="health-leg" value={draft.soundnessLeg} onChange={(e) => set({ soundnessLeg: e.target.value as SoundnessLeg | '' })}>
                      <option value="">{t('health.form.none')}</option>
                      {SOUNDNESS_LEGS.map((l) => (
                        <option key={l} value={l}>
                          {t(`health.soundness.leg.${l}`)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ) : null}
              </div>
              <Field label={t('health.soundness.linkLabel')} htmlFor="health-url" hint={problemFor('url') ?? t('health.soundness.linkHint')}>
                <Input id="health-url" type="url" value={draft.externalUrl} onChange={(e) => set({ externalUrl: e.target.value })} />
              </Field>
            </>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('health.form.performedByPerson')} htmlFor="health-person" hint={problemFor('performer')}>
              <Select id="health-person" value={draft.performedByPersonId} onChange={(e) => set({ performedByPersonId: e.target.value })}>
                <option value="">{t('health.form.none')}</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('health.form.performedByContact')} htmlFor="health-contact">
              <Select id="health-contact" value={draft.performedByContactId} onChange={(e) => set({ performedByContactId: e.target.value })}>
                <option value="">{t('health.form.none')}</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label={t('health.bodyLabel')} htmlFor="health-body">
            <Textarea id="health-body" rows={3} value={draft.body} onChange={(e) => set({ body: e.target.value })} />
          </Field>
          <Field
            label={t('health.validUntilLabel')}
            htmlFor="health-valid"
            hint={
              problemFor('range', 'validUntil') ??
              (isValiditySuggested(draft) ? t('health.form.validSuggested') : t('health.validUntilHint'))
            }
          >
            <Input
              id="health-valid"
              type="date"
              value={draft.validUntil}
              onChange={(e) => set({ validUntil: e.target.value, validUntilTouched: true })}
            />
          </Field>
          {draft.validUntil !== '' ? (
            <Toggle
              checked={draft.addReminder}
              onChange={(addReminder) => set({ addReminder })}
              label={t('health.addReminder').replace('{days}', String(REMINDER_LEAD_DAYS))}
            />
          ) : null}
          {recurring ? (
            <Field label={t('health.form.repeat')} htmlFor="health-repeat" hint={problemFor('repeat') ?? t('health.form.repeatHint')}>
              <Input
                id="health-repeat"
                inputMode="numeric"
                placeholder={t('health.form.repeatPlaceholder')}
                value={draft.repeatWeeks}
                onChange={(e) => set({ repeatWeeks: e.target.value })}
              />
            </Field>
          ) : null}
          <Toggle
            checked={!draft.done}
            onChange={(planned) => set({ done: !planned })}
            label={t('health.form.planned')}
          />
          {error !== null ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
          <div className="flex items-center justify-between gap-2 pt-1">
            {editing !== null && editing !== 'new' ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => void onDelete()} disabled={busy}>
                {t('health.delete')}
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setEditing(null)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" size="sm" disabled={busy || invalid}>
                {busy ? t('common.saving') : t('common.save')}
              </Button>
            </div>
          </div>
        </form>
      </Dialog>
    </Card>
  );
}
