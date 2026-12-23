'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { StickyNote } from 'lucide-react';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/FormControls';
import { getBrowserSupabase } from '@/lib/supabase/browser';
import { StableNoteConflictError } from '@/data/stableNoteRepository';
import { noteForSlot, saveStableNoteWeb } from '@/services/stableNotes/stableNoteWeb';
import { StableNoteRuleError } from '@/services/stableNotes/stableNoteRules';
import { useTranslation } from '@/i18n/LocaleProvider';
import { formatDayKey } from '@/services/format';
import { log } from '@/lib/log';
import { cn } from '@/lib/cn';
import { STABLE_NOTE_MAX_LENGTH, type StableNoteScope } from '@/types/stableNote';
import type { StableNoteRow } from '@/types/db';

/**
 * F25 stable note on the planning board: one note for the week and one per
 * day, for everyone in the stable. Staff write (is_staff, RLS); owner and vet
 * read. Same rules as the app; a note someone else wrote first is kept and
 * the writer is told — never a silent overwrite.
 */
export function StableNotesPanel({
  orgId,
  days,
  todayKey,
  notes,
  canEdit,
  names,
}: {
  orgId: string;
  days: readonly string[];
  todayKey: string;
  notes: readonly StableNoteRow[];
  canEdit: boolean;
  names: Readonly<Record<string, string>>;
}) {
  const { t } = useTranslation();
  const [day, setDay] = useState<string>(days.includes(todayKey) ? todayKey : days[0]!);
  return (
    <Card>
      <CardBody className="space-y-4">
        <NoteEditor
          key={`week:${days[0]}`}
          orgId={orgId}
          scope="week"
          dayKey={days[0]!}
          title={t('stableNote.weekTitle')}
          note={noteForSlot(notes, 'week', days[0]!)}
          canEdit={canEdit}
          names={names}
        />
        <div className="space-y-2 border-t border-line pt-4">
          <div role="group" aria-label={t('stableNote.dayPicker')} className="flex flex-wrap gap-1.5">
            {days.map((d) => {
              const has = noteForSlot(notes, 'day', d) !== null;
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={d === day}
                  onClick={() => setDay(d)}
                  className={cn(
                    'inline-flex min-h-9 items-center gap-1 rounded-md border px-2.5 text-[12px]',
                    d === day ? 'border-primary bg-surface-muted text-text-primary' : 'border-line text-text-secondary hover:bg-surface-muted',
                  )}
                >
                  {formatDayKey(d).split(' ').slice(0, 2).join(' ')}
                  {has ? <StickyNote size={12} aria-hidden /> : null}
                </button>
              );
            })}
          </div>
          <NoteEditor
            key={`day:${day}`}
            orgId={orgId}
            scope="day"
            dayKey={day}
            title={t('stableNote.dayTitle').replace('{day}', formatDayKey(day))}
            note={noteForSlot(notes, 'day', day)}
            canEdit={canEdit}
            names={names}
          />
        </div>
      </CardBody>
    </Card>
  );
}

function NoteEditor({
  orgId,
  scope,
  dayKey,
  title,
  note,
  canEdit,
  names,
}: {
  orgId: string;
  scope: StableNoteScope;
  dayKey: string;
  title: string;
  note: StableNoteRow | null;
  canEdit: boolean;
  names: Readonly<Record<string, string>>;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note?.body ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const id = `stable-note-${scope}`;

  async function save(): Promise<void> {
    setBusy(true);
    setMessage(null);
    try {
      await saveStableNoteWeb(getBrowserSupabase(), { orgId, scope, dayKey, body: draft, base: note });
      setEditing(false);
    } catch (err: unknown) {
      if (err instanceof StableNoteConflictError) {
        setMessage(t('stableNote.conflict'));
        setEditing(false);
      } else if (err instanceof StableNoteRuleError) {
        setMessage(t('stableNote.saveError'));
        return;
      } else {
        log.error('stable note: save failed', { error: err instanceof Error ? err.message : String(err) });
        setMessage(t('stableNote.saveError'));
        return;
      }
    } finally {
      setBusy(false);
    }
    router.refresh();
  }

  const author = note?.updated_by ? names[note.updated_by] : undefined;
  return (
    <section aria-labelledby={`${id}-title`} className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h3 id={`${id}-title`} className="text-[14px] font-semibold text-text-primary">
          {title}
        </h3>
        {canEdit && !editing ? (
          <Button
            size="sm"
            variant="secondary"
            aria-label={`${note ? t('stableNote.edit') : t('stableNote.add')}: ${title}`}
            onClick={() => {
              setDraft(note?.body ?? '');
              setEditing(true);
              setMessage(null);
            }}
          >
            {note ? t('stableNote.edit') : t('stableNote.add')}
          </Button>
        ) : null}
      </div>
      {editing ? (
        <div className="space-y-2">
          <Textarea
            id={id}
            aria-label={title}
            maxLength={STABLE_NOTE_MAX_LENGTH}
            placeholder={t('stableNote.placeholder')}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="flex gap-2">
            <Button size="sm" disabled={busy} onClick={() => void save()}>
              {t('stableNote.save')}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(false)}>
              {t('stableNote.cancel')}
            </Button>
          </div>
        </div>
      ) : note ? (
        <div>
          <p className="whitespace-pre-wrap text-[14px] text-text-primary" data-testid={`${id}-body`}>
            {note.body}
          </p>
          {author ? <p className="text-[12px] text-text-tertiary">{author}</p> : null}
        </div>
      ) : (
        <p className="text-[13px] text-text-secondary">{canEdit ? t('stableNote.emptyEditable') : t('stableNote.empty')}</p>
      )}
      {message !== null ? (
        <p role="alert" className="text-[13px] text-danger">
          {message}
        </p>
      ) : null}
    </section>
  );
}
