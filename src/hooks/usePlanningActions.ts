'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/i18n/LocaleProvider';
import { getBrowserSupabase } from '@/lib/supabase/browser';
import { log } from '@/lib/log';
import { movePatch, outcomePatch, type Outcome } from '@/services/planning/boardActions';
import { applyToMany, editorOf, type BoardOccurrence, type WriteSummary } from '@/services/planning/planningWrites';
import type { PlanningPayload } from '@/services/planning/planningLoader';
import type { PlanPatch } from '@/data/planningRepository';
import type { EventOccurrence } from '@/types/calendar';

export interface PlanItemEdit {
  outcome?: Outcome;
  personId?: string | null;
  moveToDayKey?: string;
}

class NoteTooLongError extends Error {}

/**
 * The write half of the planning screens (board + rider board): busy/error/
 * notice state, conflict notices, refresh after every write.
 */
export function usePlanningActions(payload: PlanningPayload) {
  const { t } = useTranslation();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const occurrenceByKey = useMemo(
    () => new Map<string, EventOccurrence>(payload.occurrences.map((o) => [o.key, o])),
    [payload.occurrences],
  );
  const masters = useMemo(() => new Map(payload.events.map((e) => [e.id, e])), [payload.events]);

  const finish = async (summary: WriteSummary, okMessage: string): Promise<void> => {
    if (summary.conflicts.length > 0) {
      const editor = await editorOf(getBrowserSupabase(), summary.conflicts[0]!);
      const who = editor ? (payload.profileNames[editor] ?? t('planning.someoneElse')) : t('planning.someoneElse');
      setNotice(t('planning.conflict').replace('{name}', who).replace('{n}', String(summary.conflicts.length)));
    } else {
      setNotice(okMessage.replace('{n}', String(summary.written)));
    }
    router.refresh();
  };

  const run = async (work: () => Promise<void>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
      return true;
    } catch (err: unknown) {
      if (err instanceof NoteTooLongError) {
        setError(t('planning.noteTooLong'));
        return false;
      }
      log.error('planning: write failed', { error: err instanceof Error ? err.message : String(err) });
      setError(t('planning.errorSave'));
      router.refresh();
      return false;
    } finally {
      setBusy(false);
    }
  };

  const patchForOutcome = (outcome: Outcome): PlanPatch => {
    const patch = outcomePatch(outcome);
    if ('error' in patch) throw new NoteTooLongError('note too long');
    return patch;
  };

  /** Applies `patchFor` to many occurrences and reports the result. */
  const applyMany = (targets: readonly BoardOccurrence[], patchFor: (o: BoardOccurrence) => PlanPatch | null): Promise<boolean> =>
    run(async () => {
      const summary = await applyToMany(getBrowserSupabase(), targets, masters, patchFor);
      await finish(summary, t('planning.bulkDone'));
    });

  /** One item's edit from the item dialog. */
  const saveItem = (key: string, edit: PlanItemEdit): Promise<boolean> => {
    const occurrence = occurrenceByKey.get(key);
    if (!occurrence) return Promise.resolve(false);
    return run(async () => {
      const patch: PlanPatch = {
        ...(edit.outcome ? patchForOutcome(edit.outcome) : {}),
        ...(edit.personId !== undefined ? { assignee_person_id: edit.personId } : {}),
        ...(edit.moveToDayKey ? (movePatch(occurrence, edit.moveToDayKey) ?? {}) : {}),
      };
      const summary = await applyToMany(getBrowserSupabase(), [occurrence], masters, () => patch);
      await finish(summary, t('planning.saved'));
    });
  };

  return { busy, error, notice, setError, setNotice, run, applyMany, saveItem, patchForOutcome, occurrenceByKey, masters };
}
