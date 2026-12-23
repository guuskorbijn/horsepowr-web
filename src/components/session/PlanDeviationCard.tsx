'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/FormControls';
import { useCan } from '@/components/shell/SessionContext';
import { getBrowserSupabase } from '@/lib/supabase/browser';
import { updatePlanDeviation, type PlanDeviationInput } from '@/data/annotationRepository';
import { useTranslation } from '@/i18n/LocaleProvider';
import { log } from '@/lib/log';
import { PLAN_DEVIATIONS, REPLACED_BY, type PlanDeviation, type ReplacedBy } from '@/types/session';
import { NOT_DONE_REASONS, type NotDoneReason } from '@/types/calendar';

/**
 * §6.5 / F8: how a session started from a planned item compared to the plan.
 * Same fields and rules as the app (mirrored planDeviation). Only rendered
 * for a planned session; owner/vet see it read-only.
 */
export function PlanDeviationCard({ sessionId, initial }: { sessionId: string; initial: PlanDeviationInput }) {
  const { t } = useTranslation();
  const canEdit = useCan('canEdit');
  const router = useRouter();
  const [form, setForm] = useState<PlanDeviationInput>(initial);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const changed = form.plan_deviation === 'adjusted' || form.plan_deviation === 'replaced';

  function set<K extends keyof PlanDeviationInput>(key: K, value: PlanDeviationInput[K]): void {
    setForm((prev) => ({ ...prev, [key]: value }));
    setState('idle');
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setState('saving');
    try {
      await updatePlanDeviation(getBrowserSupabase(), sessionId, form);
      setState('saved');
      router.refresh();
    } catch (err: unknown) {
      log.error('session: deviation save failed', { error: err instanceof Error ? err.message : String(err) });
      setState('error');
    }
  }

  if (!canEdit) {
    const kind = initial.plan_deviation;
    return (
      <Card as="section">
        <CardHeader title={t('deviation.title')} subtitle={t('deviation.planned')} />
        <CardBody className="space-y-1 text-[14px] text-text-primary">
          <p>{kind ? t(`deviation.kind.${kind}`) : t('deviation.notSet')}</p>
          {initial.replaced_by ? (
            <p className="text-text-secondary">
              {t('deviation.replacedByLabel')}: {t(`deviation.replacedBy.${initial.replaced_by}`)}
            </p>
          ) : null}
          {initial.deviation_reason ? (
            <p className="text-text-secondary">
              {t('deviation.reasonLabel')}: {t(`planning.reason.${initial.deviation_reason}`)}
            </p>
          ) : null}
          {initial.deviation_note ? <p className="whitespace-pre-wrap">{initial.deviation_note}</p> : null}
        </CardBody>
      </Card>
    );
  }

  return (
    <Card as="section">
      <CardHeader title={t('deviation.title')} subtitle={t('deviation.planned')} />
      <CardBody>
        <form className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={(e) => void submit(e)}>
          <Field label={t('deviation.title')} htmlFor="plan_deviation">
            <Select
              id="plan_deviation"
              value={form.plan_deviation ?? ''}
              onChange={(e) => set('plan_deviation', (e.target.value || null) as PlanDeviation | null)}
            >
              <option value="">{t('deviation.notSet')}</option>
              {PLAN_DEVIATIONS.map((d) => (
                <option key={d} value={d}>
                  {t(`deviation.kind.${d}`)}
                </option>
              ))}
            </Select>
          </Field>
          {form.plan_deviation === 'replaced' ? (
            <Field label={t('deviation.replacedByLabel')} htmlFor="replaced_by">
              <Select
                id="replaced_by"
                value={form.replaced_by ?? ''}
                onChange={(e) => set('replaced_by', (e.target.value || null) as ReplacedBy | null)}
              >
                <option value="">—</option>
                {REPLACED_BY.map((r) => (
                  <option key={r} value={r}>
                    {t(`deviation.replacedBy.${r}`)}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {changed ? (
            <>
              <Field label={t('deviation.reasonLabel')} htmlFor="deviation_reason">
                <Select
                  id="deviation_reason"
                  value={form.deviation_reason ?? ''}
                  onChange={(e) => set('deviation_reason', (e.target.value || null) as NotDoneReason | null)}
                >
                  <option value="">—</option>
                  {NOT_DONE_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {t(`planning.reason.${r}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('deviation.noteLabel')} htmlFor="deviation_note">
                <Input
                  id="deviation_note"
                  maxLength={500}
                  placeholder={t('deviation.notePlaceholder')}
                  value={form.deviation_note ?? ''}
                  onChange={(e) => set('deviation_note', e.target.value || null)}
                />
              </Field>
            </>
          ) : null}
          <div className="flex items-center gap-3 sm:col-span-2">
            <Button type="submit" disabled={state === 'saving'}>
              {t('deviation.save')}
            </Button>
            {state === 'saved' ? <span className="text-[13px] text-success">{t('deviation.saved')}</span> : null}
            {state === 'error' ? (
              <span role="alert" className="text-[13px] text-danger">
                {t('deviation.error')}
              </span>
            ) : null}
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
