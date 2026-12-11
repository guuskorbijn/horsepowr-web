'use client';

import { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/FormControls';
import { useTranslation } from '@/i18n/LocaleProvider';
import { formatDayKey } from '@/services/format';
import type { ActivityType, Person } from '@/types/people';
import type { QuickAddDraft } from '@/services/planning/boardActions';

export interface QuickAddTarget {
  horseId: string;
  horseName: string;
  dayKey: string;
  timeZone: string;
  locationId: string | null;
}

/** Horse + day prefilled; pick an activity type, a person and (optionally) a time. */
export function QuickAddDialog({
  target,
  people,
  activityTypes,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  target: QuickAddTarget | null;
  people: readonly Person[];
  activityTypes: readonly ActivityType[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (draft: QuickAddDraft) => void;
}) {
  const { t } = useTranslation();
  const [typeId, setTypeId] = useState('');
  const [personId, setPersonId] = useState('');
  const [time, setTime] = useState('');
  const [title, setTitle] = useState('');
  if (target === null) return null;
  const activityType = activityTypes.find((a) => a.id === typeId) ?? null;

  return (
    <Dialog open onClose={onClose} title={t('planning.quickAddTitle')}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({
            horseId: target.horseId,
            dayKey: target.dayKey,
            time: time.length > 0 ? time : null,
            activityType,
            personId: personId.length > 0 ? personId : null,
            title,
            timeZone: target.timeZone,
            locationId: target.locationId,
          });
        }}
      >
        <p className="text-[13px] text-text-secondary">
          {target.horseName} · {formatDayKey(target.dayKey)} · {target.timeZone.replace(/_/g, ' ')}
        </p>
        <Field label={t('planning.activityType')} htmlFor="qa-type">
          <Select id="qa-type" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
            <option value="">{t('planning.noActivityType')}</option>
            {activityTypes.filter((a) => !a.archived).map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </Select>
        </Field>
        <Field label={t('planning.titleLabel')} htmlFor="qa-title" hint={t('planning.titleHint')}>
          <Input id="qa-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={t('planning.person')} htmlFor="qa-person">
          <Select id="qa-person" value={personId} onChange={(e) => setPersonId(e.target.value)}>
            <option value="">{t('planning.nobody')}</option>
            {people.filter((p) => p.active).map((p) => (
              <option key={p.id} value={p.id}>{p.display_name}</option>
            ))}
          </Select>
        </Field>
        <Field label={t('planning.time')} htmlFor="qa-time" hint={t('planning.timeHint')}>
          <Input id="qa-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        {error ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>{t('planning.cancel')}</Button>
          <Button type="submit" disabled={busy}>{t('planning.add')}</Button>
        </div>
      </form>
    </Dialog>
  );
}
