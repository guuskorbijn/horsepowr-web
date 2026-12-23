'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Archive, ArchiveRestore, MapPin, Pencil, Plus, ShieldCheck, UserCog } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusPill } from '@/components/ui/StatusPill';
import { HorseAvatar } from '@/components/horse/HorseAvatar';
import { HorseFormDialog } from '@/components/manage/HorseFormDialog';
import { LocationFormDialog } from '@/components/manage/LocationFormDialog';
import { Dialog } from '@/components/ui/Dialog';
import { Toggle } from '@/components/ui/FormControls';
import { TeamCard } from '@/components/settings/TeamCard';
import { getBrowserSupabase } from '@/lib/supabase/browser';
import { archiveHorse, unarchiveHorse } from '@/data/horseRepository';
import { horseStatus, horseStatusLabelKey, listedHorses } from '@/services/horse/horseVisibility';
import { log } from '@/lib/log';
import type { TeamData } from '@/services/team/teamLoader';
import { useTranslation } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/cn';
import type { HorseRow, LocationRow, UserRole } from '@/types/db';

type Tab = 'horses' | 'locations' | 'team';

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx === -1) return [...list, item];
  const copy = list.slice();
  copy[idx] = item;
  return copy;
}

export function ManagementView({
  orgId,
  initialHorses,
  initialLocations,
  canManage,
  currentUser,
  userId,
  team,
}: {
  orgId: string;
  initialHorses: HorseRow[];
  initialLocations: LocationRow[];
  canManage: boolean;
  currentUser: { name: string; email: string; role: UserRole };
  userId: string;
  /** Trainer only: invitations + owner-contacts. */
  team: TeamData | null;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('horses');
  const [horses, setHorses] = useState(initialHorses);
  const [locations, setLocations] = useState(initialLocations);
  const [showArchived, setShowArchived] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<HorseRow | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const state = (h: HorseRow) => ({ id: h.id, active: h.active, archivedAt: h.archived_at });
  // Archived horses (stopped for good) only behind the toggle; inactive (rehab) stay listed with a badge.
  const shown = useMemo(
    () => listedHorses(horses.map((h) => ({ ...state(h), row: h })), showArchived).map((x) => x.row),
    [horses, showArchived],
  );
  const archivedCount = horses.filter((h) => h.archived_at !== null).length;

  async function applyArchive(horse: HorseRow, action: 'archive' | 'unarchive-inactive' | 'unarchive-active'): Promise<void> {
    setArchiveBusy(true);
    setArchiveError(null);
    try {
      const supa = getBrowserSupabase();
      const updated =
        action === 'archive'
          ? await archiveHorse(supa, horse.id)
          : await unarchiveHorse(supa, horse.id, action === 'unarchive-active');
      setHorses((prev) => upsert(prev, updated));
      setArchiveTarget(null);
    } catch (err: unknown) {
      log.error('horses: archive change failed', { error: err instanceof Error ? err.message : String(err) });
      setArchiveError(t('horses.archiveError'));
    } finally {
      setArchiveBusy(false);
    }
  }

  const [horseDialog, setHorseDialog] = useState<{ open: boolean; existing: HorseRow | null }>({
    open: false,
    existing: null,
  });
  const [locationDialog, setLocationDialog] = useState<{
    open: boolean;
    existing: LocationRow | null;
  }>({ open: false, existing: null });

  const locationName = (id: string | null) =>
    locations.find((l) => l.id === id)?.name ?? t('common.unassigned');

  return (
    <div className="space-y-6">

      <div className="flex gap-1 border-b border-line">
        <TabButton active={tab === 'horses'} onClick={() => setTab('horses')} label={t('horses.tabHorses')} />
        <TabButton active={tab === 'locations'} onClick={() => setTab('locations')} label={t('horses.tabLocations')} />
        <TabButton active={tab === 'team'} onClick={() => setTab('team')} label={t('horses.tabTeam')} />
      </div>

      {tab === 'horses' ? (
        <Card>
          <CardHeader
            title={t('horses.tabHorses')}
            subtitle={`${shown.length} ${t(shown.length === 1 ? 'horses.oneHorse' : 'horses.manyHorses')}`}
            action={
              canManage ? (
                <Button size="sm" onClick={() => setHorseDialog({ open: true, existing: null })}>
                  <Plus size={15} /> {t('horses.addHorse')}
                </Button>
              ) : undefined
            }
          />
          <CardBody className="p-0">
            {archivedCount > 0 ? (
              <div className="border-b border-line px-5 py-2.5">
                <Toggle label={`${t('horses.showArchived')} (${archivedCount})`} checked={showArchived} onChange={setShowArchived} />
              </div>
            ) : null}
            <ul className="divide-y divide-line">
              {shown.map((horse) => (
                <li key={horse.id} className="flex items-center gap-3 px-5 py-3">
                  <HorseAvatar photoUrl={horse.photo_url} name={horse.name} />
                  <Link href={`/horses/${horse.id}`} className="min-w-0 flex-1 hover:underline">
                    <span className="block truncate font-medium text-text-primary">
                      {horse.name}
                    </span>
                    <span className="block truncate text-[12px] text-text-secondary">
                      {horse.discipline ?? t('horses.noDiscipline')} · {locationName(horse.location_id)}
                    </span>
                  </Link>
                  {horseStatus(state(horse)) !== 'active' ? (
                    <StatusPill tone="muted">{t(horseStatusLabelKey(state(horse)))}</StatusPill>
                  ) : null}
                  {canManage ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`${t(horse.archived_at ? 'horses.unarchiveButton' : 'horses.archiveButton')}: ${horse.name}`}
                      onClick={() => {
                        setArchiveError(null);
                        setArchiveTarget(horse);
                      }}
                    >
                      {horse.archived_at ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                    </Button>
                  ) : null}
                  {canManage ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setHorseDialog({ open: true, existing: horse })}
                    >
                      <Pencil size={14} /> {t('common.edit')}
                    </Button>
                  ) : null}
                </li>
              ))}
              {shown.length === 0 ? (
                <li className="px-5 py-6 text-[14px] text-text-secondary">
                  {t('horses.noHorsesTitle')} {canManage ? t('horses.noHorsesHint') : ''}
                </li>
              ) : null}
            </ul>
          </CardBody>
        </Card>
      ) : null}

      {tab === 'locations' ? (
        <Card>
          <CardHeader
            title={t('horses.tabLocations')}
            subtitle={`${locations.length} ${t(locations.length === 1 ? 'horses.oneLocation' : 'horses.manyLocations')}`}
            action={
              canManage ? (
                <Button size="sm" onClick={() => setLocationDialog({ open: true, existing: null })}>
                  <Plus size={15} /> {t('horses.addLocation')}
                </Button>
              ) : undefined
            }
          />
          <CardBody className="p-0">
            <ul className="divide-y divide-line">
              {locations.map((loc) => (
                <li key={loc.id} className="flex items-center gap-3 px-5 py-3">
                  <MapPin size={18} className="text-text-tertiary" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-text-primary">{loc.name}</span>
                    {loc.country ? (
                      <span className="block text-[12px] text-text-secondary">{loc.country}</span>
                    ) : null}
                  </span>
                  {canManage ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setLocationDialog({ open: true, existing: loc })}
                    >
                      <Pencil size={14} /> {t('common.edit')}
                    </Button>
                  ) : null}
                </li>
              ))}
              {locations.length === 0 ? (
                <li className="px-5 py-6 text-[14px] text-text-secondary">{t('horses.noLocations')}</li>
              ) : null}
            </ul>
          </CardBody>
        </Card>
      ) : null}

      {tab === 'team' ? (
        <Card>
          <CardHeader title={t('horses.teamTitle')} />
          <CardBody className="space-y-4">
            <div className="flex items-center gap-3 rounded-md border border-line px-4 py-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-primary">
                <UserCog size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-text-primary">{currentUser.name}</p>
                <p className="truncate text-[12px] text-text-secondary">{currentUser.email}</p>
              </div>
              <StatusPill tone="info" icon={<ShieldCheck size={13} />}>
                {t(`roles.${currentUser.role}`)}
              </StatusPill>
            </div>
            {canManage ? null : <p className="text-[13px] text-text-secondary">{t('horses.teamNote')}</p>}
          </CardBody>
        </Card>
      ) : null}
      {tab === 'team' && canManage && team !== null ? (
        <TeamCard orgId={orgId} userId={userId} invitations={team.invitations} ownerContacts={team.ownerContacts} />
      ) : null}

      <Dialog
        open={archiveTarget !== null}
        onClose={() => setArchiveTarget(null)}
        title={archiveTarget?.archived_at ? t('horses.unarchiveTitle') : t('horses.archiveTitle')}
      >
        {archiveTarget ? (
          <div className="space-y-4">
            <p className="text-[14px] text-text-primary">
              {archiveTarget.archived_at ? t('horses.unarchiveMessage') : t('horses.archiveMessage')}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" size="sm" disabled={archiveBusy} onClick={() => setArchiveTarget(null)}>
                {t('common.cancel')}
              </Button>
              {archiveTarget.archived_at ? (
                <>
                  <Button variant="secondary" size="sm" disabled={archiveBusy} onClick={() => void applyArchive(archiveTarget, 'unarchive-inactive')}>
                    {t('horses.unarchiveKeepInactive')}
                  </Button>
                  <Button size="sm" disabled={archiveBusy} onClick={() => void applyArchive(archiveTarget, 'unarchive-active')}>
                    {t('horses.unarchiveActivate')}
                  </Button>
                </>
              ) : (
                <Button variant="danger" size="sm" disabled={archiveBusy} onClick={() => void applyArchive(archiveTarget, 'archive')}>
                  {t('horses.archiveAction')}
                </Button>
              )}
            </div>
            {archiveError !== null ? (
              <p role="alert" className="text-[13px] text-danger">
                {archiveError}
              </p>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      {canManage ? (
        <>
          <HorseFormDialog
            open={horseDialog.open}
            onClose={() => setHorseDialog({ open: false, existing: null })}
            orgId={orgId}
            locations={locations}
            existing={horseDialog.existing}
            onSaved={(horse) => setHorses((prev) => upsert(prev, horse))}
          />
          <LocationFormDialog
            open={locationDialog.open}
            onClose={() => setLocationDialog({ open: false, existing: null })}
            orgId={orgId}
            existing={locationDialog.existing}
            onSaved={(loc) => setLocations((prev) => upsert(prev, loc))}
          />
        </>
      ) : null}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        '-mb-px border-b-2 px-4 py-2.5 text-[14px] font-medium transition-colors',
        active
          ? 'border-primary text-primary'
          : 'border-transparent text-text-secondary hover:text-text-primary',
      )}
    >
      {label}
    </button>
  );
}
