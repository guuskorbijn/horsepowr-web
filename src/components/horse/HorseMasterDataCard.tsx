'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Input, Field } from '@/components/ui/Input';
import { getBrowserSupabase } from '@/lib/supabase/browser';
import { updateHorse } from '@/data/horseRepository';
import { createContact, linkContactToHorse, unlinkContactFromHorse } from '@/data/contactRepository';
import { MASTER_DATA_FIELDS, filledMasterData, type MasterDataField, type MasterDataValues } from '@/services/horse/masterData';
import { masterDataFromRow, masterDataPatch, ownerLinkDiff, ownersByIds } from '@/services/horse/masterDataForm';
import { useSavedSnapshot } from '@/hooks/useSavedSnapshot';
import { useTranslation } from '@/i18n/LocaleProvider';
import { log } from '@/lib/log';
import type { ContactRow } from '@/types/db';

/**
 * Registration (registered name, FEI ID, UELN, studbook, pedigree) and the
 * horse's owners. Editing is stable management (trainer); saving touches only
 * the master-data columns and the OWNER links — a vet or farrier linked to the
 * horse stays linked.
 */
export function HorseMasterDataCard({
  horseId,
  orgId,
  userId,
  canManage,
  values: serverValues,
  owners: serverOwners,
  ownerContacts: serverOwnerContacts,
}: {
  horseId: string;
  orgId: string;
  userId: string;
  canManage: boolean;
  values: MasterDataValues;
  /** Owner contacts linked to this horse. */
  owners: readonly ContactRow[];
  /** Every owner contact of the org, to pick from. */
  ownerContacts: readonly ContactRow[];
}) {
  const { t } = useTranslation();
  const router = useRouter();
  // What a save wrote shows at once, without waiting on router.refresh().
  const [values, showValues] = useSavedSnapshot(serverValues);
  const [owners, showOwners] = useSavedSnapshot(serverOwners);
  const [ownerContacts, showOwnerContacts] = useSavedSnapshot(serverOwnerContacts);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Record<MasterDataField, string>>(() => toDraft(values));
  const [selected, setSelected] = useState<string[]>([]);
  const [newOwner, setNewOwner] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filled = filledMasterData(values);

  const start = (): void => {
    setDraft(toDraft(values));
    setSelected(owners.map((o) => o.id));
    setNewOwner('');
    setError(null);
    setOpen(true);
  };

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supa = getBrowserSupabase();
    try {
      showValues(masterDataFromRow(await updateHorse(supa, horseId, masterDataPatch(draft))));
    } catch (err) {
      log.error('master data: save failed', { error: err instanceof Error ? err.message : String(err) });
      setError(t('horses.masterData.errorSave'));
      setBusy(false);
      return;
    }
    // Owners second: master data that saved stays saved if a link fails.
    try {
      const next = [...selected];
      let contacts = ownerContacts;
      if (newOwner.trim() !== '') {
        const created = await createContact(supa, orgId, userId, {
          name: newOwner.trim(),
          role: 'owner',
          company: null,
          phone: null,
          email: null,
          notes: null,
        });
        next.push(created.id);
        contacts = [...contacts, created];
        showOwnerContacts(contacts);
        setSelected(next);
        setNewOwner('');
      }
      const { link, unlink } = ownerLinkDiff(
        owners.map((o) => o.id),
        next,
      );
      for (const id of link) await linkContactToHorse(supa, horseId, id);
      for (const id of unlink) await unlinkContactFromHorse(supa, horseId, id);
      showOwners(ownersByIds(contacts, next));
      setOpen(false);
    } catch (err) {
      log.error('master data: owners failed', { error: err instanceof Error ? err.message : String(err) });
      setError(t('horses.masterData.errorOwners'));
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  const toggle = (id: string): void =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  return (
    <Card>
      <CardHeader
        title={t('horses.masterData.title')}
        action={
          canManage ? (
            <Button size="sm" variant="secondary" onClick={start}>
              <Pencil size={14} /> {t('horses.masterData.edit')}
            </Button>
          ) : undefined
        }
      />
      <CardBody>
        {filled.length === 0 ? (
          <p className="text-[14px] text-text-secondary">
            {t('horses.masterData.emptyTitle')}
            {canManage ? ` ${t('horses.masterData.emptySubtitle')}` : ''}
          </p>
        ) : (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3" data-testid="master-data">
            {filled.map(({ field, value }) => (
              <div key={field}>
                <dt className="text-[12px] text-text-tertiary">{t(`horses.masterData.${field}`)}</dt>
                <dd className="text-[15px] text-text-primary">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="mt-4">
          <p className="text-[12px] text-text-tertiary">{t('horses.masterData.owners')}</p>
          <p className="text-[15px] text-text-primary" data-testid="owners">
            {owners.length === 0 ? (
              <span className="text-text-secondary">{t('horses.masterData.noOwners')}</span>
            ) : (
              owners.map((o) => o.name).join(', ')
            )}
          </p>
        </div>
      </CardBody>

      <Dialog open={open} onClose={() => setOpen(false)} title={t('horses.masterData.editTitle')}>
        <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {MASTER_DATA_FIELDS.map(({ field, maxLength, identifier }) => (
              <Field key={field} label={t(`horses.masterData.${field}`)} htmlFor={`md-${field}`}>
                <Input
                  id={`md-${field}`}
                  value={draft[field]}
                  maxLength={maxLength}
                  autoCapitalize={identifier ? 'characters' : undefined}
                  spellCheck={identifier ? false : undefined}
                  onChange={(e) => setDraft({ ...draft, [field]: e.target.value })}
                />
              </Field>
            ))}
          </div>
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-text-primary">{t('horses.masterData.owners')}</legend>
            <div className="max-h-48 space-y-1.5 overflow-y-auto">
              {ownerContacts.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-[14px] text-text-primary">
                  <input type="checkbox" checked={selected.includes(c.id)} onChange={() => toggle(c.id)} />
                  {c.name}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label={t('horses.masterData.newOwner')} htmlFor="md-new-owner">
            <Input
              id="md-new-owner"
              placeholder={t('horses.masterData.newOwnerPlaceholder')}
              value={newOwner}
              maxLength={120}
              onChange={(e) => setNewOwner(e.target.value)}
            />
          </Field>
          {error !== null ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={busy}>
              {busy ? t('common.saving') : t('common.save')}
            </Button>
          </div>
        </form>
      </Dialog>
    </Card>
  );
}

function toDraft(values: MasterDataValues): Record<MasterDataField, string> {
  return Object.fromEntries(MASTER_DATA_FIELDS.map(({ field }) => [field, values[field] ?? ''])) as Record<
    MasterDataField,
    string
  >;
}
