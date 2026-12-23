'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, Plus } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Input, Field } from '@/components/ui/Input';
import { getBrowserSupabase } from '@/lib/supabase/browser';
import { createDocumentLink, tombstoneHorseDocument } from '@/data/documentRepository';
import { addHorseDocument, documentProblem, formatBytes } from '@/services/documents/horseDocuments';
import { ALLOWED_DOCUMENT_MIME_TYPES } from '@/constants/documents';
import { useTranslation } from '@/i18n/LocaleProvider';
import { useSavedSnapshot } from '@/hooks/useSavedSnapshot';
import { formatCalendarDate } from '@/services/format';
import { log } from '@/lib/log';
import type { HorseDocumentRow } from '@/types/db';

/**
 * Documents per horse: list, upload, open via a short-lived signed link,
 * remove (a tombstone — the file stays in the private bucket).
 */
export function HorseDocumentsCard({
  horseId,
  orgId,
  userId,
  canEdit,
  documents: serverDocuments,
}: {
  horseId: string;
  orgId: string;
  userId: string;
  canEdit: boolean;
  documents: readonly HorseDocumentRow[];
}) {
  const { t } = useTranslation();
  const router = useRouter();
  // What a save wrote shows at once, without waiting on router.refresh().
  const [documents, showDocuments] = useSavedSnapshot(serverDocuments);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<HorseDocumentRow | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const problem = file === null ? null : documentProblem(file);

  const openAdd = (): void => {
    setFile(null);
    setTitle('');
    setError(null);
    setAdding(true);
  };

  async function onUpload(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (file === null || problem !== null) return;
    setBusy(true);
    setError(null);
    try {
      const added = await addHorseDocument(getBrowserSupabase(), { orgId, userId, horseId }, file, title);
      showDocuments([added, ...documents]);
      setAdding(false);
      router.refresh();
    } catch (err) {
      log.error('documents: upload failed', { error: err instanceof Error ? err.message : String(err) });
      setError(t('documents.problem.failed'));
    } finally {
      setBusy(false);
    }
  }

  async function onOpen(doc: HorseDocumentRow): Promise<void> {
    setError(null);
    // Open the tab inside the click so a popup blocker lets it through, then
    // point it at the signed link once it exists.
    const tab = window.open('about:blank', '_blank');
    try {
      const url = await createDocumentLink(getBrowserSupabase(), doc.storage_path);
      if (tab !== null) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.location.assign(url);
      }
    } catch (err) {
      tab?.close();
      log.error('documents: link failed', { error: err instanceof Error ? err.message : String(err) });
      setError(t('documents.problem.open'));
    }
  }

  async function onRemove(): Promise<void> {
    if (removing === null) return;
    setBusy(true);
    try {
      await tombstoneHorseDocument(getBrowserSupabase(), removing.id, new Date().toISOString());
      showDocuments(documents.filter((d) => d.id !== removing.id));
      setRemoving(null);
      router.refresh();
    } catch (err) {
      log.error('documents: remove failed', { error: err instanceof Error ? err.message : String(err) });
      setError(t('documents.problem.failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title={t('documents.title')}
        subtitle={t('documents.subtitle')}
        action={
          canEdit ? (
            <Button size="sm" variant="secondary" onClick={openAdd}>
              <Plus size={14} /> {t('documents.add')}
            </Button>
          ) : undefined
        }
      />
      <CardBody>
        {error !== null && !adding && removing === null ? (
          <p role="alert" className="mb-2 text-[13px] text-danger">{error}</p>
        ) : null}
        {documents.length === 0 ? (
          <p className="text-[14px] text-text-secondary">{t('documents.empty')}</p>
        ) : (
          <ul className="divide-y divide-line" data-testid="document-list">
            {documents.map((doc) => (
              <li key={doc.id} className="flex items-center gap-3 py-2.5">
                <FileText size={16} className="shrink-0 text-text-tertiary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium text-text-primary">{doc.title}</span>
                  <span className="block text-[12px] text-text-secondary">
                    {formatCalendarDate(doc.created_at.slice(0, 10))} · {doc.file_name} · {formatBytes(doc.size_bytes)}
                  </span>
                </span>
                <Button size="sm" variant="secondary" onClick={() => void onOpen(doc)}>
                  {t('documents.open')}
                </Button>
                {canEdit ? (
                  <Button size="sm" variant="ghost" onClick={() => { setError(null); setRemoving(doc); }}>
                    {t('documents.remove')}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardBody>

      <Dialog open={adding} onClose={() => setAdding(false)} title={t('documents.addTitle')}>
        <form onSubmit={(e) => void onUpload(e)} className="space-y-4">
          <Field
            label={t('documents.fileLabel')}
            htmlFor="document-file"
            hint={problem !== null ? t(`documents.problem.${problem}`) : file !== null ? formatBytes(file.size) : undefined}
          >
            <Input
              id="document-file"
              type="file"
              accept={[...ALLOWED_DOCUMENT_MIME_TYPES, '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.txt', '.heic'].join(',')}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </Field>
          <Field label={t('documents.titleLabel')} htmlFor="document-title" hint={t('documents.titleHint')}>
            <Input id="document-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          {error !== null ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" size="sm" onClick={() => setAdding(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={busy || file === null || problem !== null}>
              {busy ? t('documents.uploading') : t('documents.upload')}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={removing !== null} onClose={() => setRemoving(null)} title={t('documents.remove')}>
        <p className="text-[14px] text-text-secondary">
          {t('documents.removeConfirm').replace('{title}', removing?.title ?? '')}
        </p>
        {error !== null ? <p role="alert" className="mt-2 text-[13px] text-danger">{error}</p> : null}
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setRemoving(null)}>
            {t('common.cancel')}
          </Button>
          <Button type="button" size="sm" disabled={busy} onClick={() => void onRemove()}>
            {t('documents.remove')}
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}
