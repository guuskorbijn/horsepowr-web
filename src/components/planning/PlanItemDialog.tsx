'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { Select, Textarea } from '@/components/ui/FormControls';
import { useTranslation } from '@/i18n/LocaleProvider';
import { formatDayKey, formatTime } from '@/services/format';
import { NOT_DONE_REASONS, type NotDoneReason } from '@/types/calendar';
import { NOT_DONE_NOTE_MAX, type Outcome } from '@/services/planning/boardActions';
import type { BoardItem } from '@/services/planning/planningBoard';
import type { Person } from '@/types/people';
import { cn } from '@/lib/cn';

export interface PlanItemEdit {
  outcome?: Outcome;
  personId?: string | null;
  moveToDayKey?: string;
}

/** Open, mark done / not done (+ reason, note), assign a person or move one item. */
export function PlanItemDialog({
  item,
  horseName,
  note,
  people,
  canEdit,
  busy,
  error,
  onClose,
  onSave,
}: {
  item: BoardItem | null;
  horseName: string | null;
  note: string | null;
  people: readonly Person[];
  canEdit: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (edit: PlanItemEdit) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState<NotDoneReason | null>(item?.notDoneReason ?? null);
  const [noteText, setNoteText] = useState(note ?? '');
  const [personId, setPersonId] = useState(item?.personId ?? '');
  const [day, setDay] = useState(item?.dayKey ?? '');
  if (item === null) return null;

  const when = item.allDay ? t('planning.allDay') : formatTime(item.startsAt, item.timeZone);
  return (
    <Dialog open onClose={onClose} title={item.title}>
      <div className="space-y-4">
        <p className="text-[13px] text-text-secondary">
          {[horseName ?? t('planning.wholeStable'), formatDayKey(item.dayKey), when, item.activityLabel]
            .filter((part): part is string => part !== null && part.length > 0)
            .join(' · ')}
        </p>
        <p className="text-[13px]">
          <span className="text-text-secondary">{t('planning.statusLabel')}: </span>
          <span className="font-medium text-text-primary">{t(`planning.status.${item.status}`)}</span>
          {item.notDoneReason ? <span className="text-text-secondary"> · {t(`planning.reason.${item.notDoneReason}`)}</span> : null}
        </p>

        {canEdit ? (
          <>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} onClick={() => onSave({ outcome: { status: 'done' } })}>
                {t('planning.markDone')}
              </Button>
              {item.status !== 'planned' ? (
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => onSave({ outcome: { status: 'planned' } })}>
                  {t('planning.markPlanned')}
                </Button>
              ) : null}
            </div>

            <fieldset className="space-y-2 rounded-md border border-line p-3">
              <legend className="px-1 text-[13px] font-medium text-text-primary">{t('planning.notDoneTitle')}</legend>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('planning.reasonLabel')}>
                {NOT_DONE_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={reason === r}
                    onClick={() => setReason(reason === r ? null : r)}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-[12px]',
                      reason === r ? 'border-primary bg-primary text-on-primary' : 'border-line-strong text-text-secondary hover:bg-surface-muted',
                    )}
                  >
                    {t(`planning.reason.${r}`)}
                  </button>
                ))}
              </div>
              <Textarea
                aria-label={t('planning.noteLabel')}
                placeholder={t('planning.noteLabel')}
                value={noteText}
                maxLength={NOT_DONE_NOTE_MAX}
                onChange={(e) => setNoteText(e.target.value)}
                rows={2}
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => onSave({ outcome: { status: 'not_done', reason, note: noteText } })}
              >
                {t('planning.markNotDone')}
              </Button>
            </fieldset>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t('planning.person')} htmlFor="pi-person">
                <Select id="pi-person" value={personId} onChange={(e) => setPersonId(e.target.value)}>
                  <option value="">{t('planning.nobody')}</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>{p.display_name}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t('planning.moveTo')} htmlFor="pi-day">
                <Input id="pi-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
              </Field>
            </div>
            <div className="flex justify-end">
              <Button
                size="sm"
                disabled={busy}
                onClick={() =>
                  onSave({
                    personId: personId.length > 0 ? personId : null,
                    ...(day.length > 0 && day !== item.dayKey ? { moveToDayKey: day } : {}),
                  })
                }
              >
                {t('planning.save')}
              </Button>
            </div>
          </>
        ) : null}

        {error ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
        <div className="flex justify-between border-t border-line pt-3">
          <Link href={`/agenda?view=day&date=${item.dayKey}`} className="text-[13px] font-medium text-primary hover:underline">
            {t('planning.openInAgenda')}
          </Link>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('planning.close')}</Button>
        </div>
      </div>
    </Dialog>
  );
}
