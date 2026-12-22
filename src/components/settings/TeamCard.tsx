'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Check } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/FormControls';
import { getBrowserSupabase } from '@/lib/supabase/browser';
import { createInvitation, DuplicateInvitationError, revokeInvitation } from '@/data/invitationRepository';
import {
  INVITABLE_ROLES,
  InvitationValidationError,
  invitationContact,
  inviteShareText,
  validateEmail,
} from '@/services/invitations/inviteRules';
import { useTranslation } from '@/i18n/LocaleProvider';
import { log } from '@/lib/log';
import type { InvitationRow } from '@/types/db';
import type { InvitableRole } from '@/types/invitation';

const ROLE_KEY: Readonly<Record<InvitableRole, string>> = {
  trainer: 'team.roleTrainer',
  staff: 'team.roleStaff',
  owner: 'team.roleOwner',
  vet: 'team.roleVet',
};

/**
 * Invite people to the stable (trainer only — the page renders this for
 * canManage). Same rules as the app (mirrored inviteRules): every role; an
 * owner invite names its owner-contact. HorsePowr sends no e-mail: the
 * trainer copies the invitation text with its code and shares it.
 */
export function TeamCard({
  orgId,
  userId,
  invitations,
  ownerContacts,
}: {
  orgId: string;
  userId: string;
  invitations: readonly InvitationRow[];
  ownerContacts: ReadonlyArray<{ id: string; name: string }>;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<InvitableRole>('staff');
  const [contactId, setContactId] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const roleLabel = (r: InvitableRole): string => t(ROLE_KEY[r]);
  const shareText = (inv: InvitationRow): string =>
    inviteShareText(t('team.shareMessage'), inv, roleLabel(inv.role as InvitableRole));

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    let input: { email: string; contactId: string | null };
    try {
      input = {
        email: validateEmail(email),
        contactId: invitationContact(role, role === 'owner' ? contactId : null),
      };
    } catch (err: unknown) {
      if (err instanceof InvitationValidationError) {
        setError(role === 'owner' && contactId === '' ? t('team.ownerContactLabel') : t('team.emailError'));
        return;
      }
      throw err;
    }
    setBusy('create');
    try {
      await createInvitation(getBrowserSupabase(), { orgId, invitedBy: userId, role, ...input });
      setEmail('');
      setContactId('');
      router.refresh();
    } catch (err: unknown) {
      if (err instanceof DuplicateInvitationError) setError(t('team.duplicateError'));
      else {
        log.error('team: invite failed', { error: err instanceof Error ? err.message : String(err) });
        setError(t('team.actionError'));
      }
    } finally {
      setBusy(null);
    }
  }

  async function revoke(id: string): Promise<void> {
    setBusy(id);
    setError(null);
    try {
      await revokeInvitation(getBrowserSupabase(), id);
      router.refresh();
    } catch (err: unknown) {
      log.error('team: revoke failed', { error: err instanceof Error ? err.message : String(err) });
      setError(t('team.actionError'));
    } finally {
      setBusy(null);
    }
  }

  async function copy(inv: InvitationRow): Promise<void> {
    try {
      await navigator.clipboard.writeText(shareText(inv));
      setCopied(inv.id);
    } catch (err: unknown) {
      log.error('team: copy failed', { error: err instanceof Error ? err.message : String(err) });
      setError(t('team.actionError'));
    }
  }

  return (
    <Card>
      <CardHeader title={t('team.screenTitle')} subtitle={t('team.screenDescription')} />
      <CardBody className="space-y-5">
        <form className="space-y-3" onSubmit={(e) => void submit(e)}>
          <Field label={t('team.emailLabel')} htmlFor="invite-email">
            <Input
              id="invite-email"
              type="email"
              autoComplete="off"
              placeholder={t('team.emailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label={t('team.roleLabel')} htmlFor="invite-role" hint={t(`team.roleHint_${role}`)}>
            <Select id="invite-role" value={role} onChange={(e) => setRole(e.target.value as InvitableRole)}>
              {INVITABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </Select>
          </Field>
          {role === 'owner' ? (
            <Field
              label={t('team.ownerContactLabel')}
              htmlFor="invite-contact"
              hint={ownerContacts.length === 0 ? t('team.ownerContactEmpty') : undefined}
            >
              <Select id="invite-contact" value={contactId} onChange={(e) => setContactId(e.target.value)}>
                <option value="">—</option>
                {ownerContacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Button type="submit" disabled={busy !== null || email.trim() === ''}>
            {busy === 'create' ? t('team.inviteBusy') : t('team.inviteButton')}
          </Button>
        </form>
        {error !== null ? (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        ) : null}
        <div>
          <h3 className="mb-2 text-[13px] font-semibold text-text-primary">{t('team.pendingTitle')}</h3>
          {invitations.length === 0 ? (
            <p className="text-[13px] text-text-secondary">{t('team.pendingEmpty')}</p>
          ) : (
            <ul className="divide-y divide-line">
              {invitations.map((inv) => (
                <li key={inv.id} className="flex flex-wrap items-center gap-2 py-2.5">
                  <div className="min-w-[12rem] flex-1">
                    <p className="text-[14px] text-text-primary">{inv.email}</p>
                    <p className="text-[12px] text-text-secondary">
                      {roleLabel(inv.role as InvitableRole)} · {t('team.codeLabel')}{' '}
                      <code className="select-all font-mono text-[12px]">{inv.id}</code>
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => void copy(inv)}>
                    {copied === inv.id ? <Check size={14} /> : <Copy size={14} />}
                    {copied === inv.id ? t('team.copied') : t('team.copyButton')}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void revoke(inv.id)}>
                    {busy === inv.id ? t('team.revokeBusy') : t('team.revokeButton')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
