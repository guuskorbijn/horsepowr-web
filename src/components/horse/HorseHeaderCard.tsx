import { horseStatusLabelKey } from '@/services/horse/horseVisibility';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { StatusPill } from '@/components/ui/StatusPill';
import { healthKindEmoji } from '@/lib/healthEmoji';
import type { HorseGlance } from '@/services/horseGlance';
import type { HorseRow } from '@/types/db';

/**
 * The horse page header (UI plan 1.6): the phone app's calm white hero —
 * avatar, name, chips, four glance tiles and the page's actions — instead of
 * a bare title. Server-rendered; translations come in as `t`.
 */
export function HorseHeaderCard({
  horse,
  placeName,
  glance,
  backHref,
  backLabel,
  actions,
  t,
}: {
  horse: HorseRow;
  placeName: string | null;
  glance: HorseGlance;
  backHref: string;
  backLabel: string;
  actions: ReactNode;
  t: (key: string) => string;
}) {
  const chips = [
    horse.discipline ?? t('horses.noDisciplineSet'),
    horse.sex ? t(`horses.sex.${horse.sex}`) : null,
    horse.level,
    placeName,
  ].filter((c): c is string => c !== null && c !== '');
  const initials = horse.name
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const last =
    glance.lastRide === null
      ? t('ux.glanceNoRide')
      : [
          glance.lastRide.daysAgo === 0
            ? t('ux.glanceToday0')
            : t('ux.glanceDaysAgo').replace('{days}', String(glance.lastRide.daysAgo)),
          glance.lastRide.minutes !== null ? `${glance.lastRide.minutes} min` : null,
        ]
          .filter(Boolean)
          .join(' · ');
  const care =
    glance.nextCare === null
      ? t('ux.glanceNoCare')
      : `${glance.nextCare.title} · ${
          glance.nextCare.daysLeft < 0
            ? t('ux.glanceExpired')
            : t('ux.glanceInDays').replace('{days}', String(glance.nextCare.daysLeft))
        }`;

  return (
    <section className="mb-6 rounded-xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
      <Link
        href={backHref}
        className="mb-4 inline-flex h-11 items-center gap-1.5 rounded-md pr-2 text-[13px] text-text-secondary hover:text-text-primary"
      >
        <ArrowLeft size={15} aria-hidden /> {backLabel}
      </Link>
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4">
          {horse.photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={horse.photo_url} alt="" className="h-16 w-16 shrink-0 rounded-full border border-line object-cover" />
          ) : (
            <span
              aria-hidden
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary-soft font-display text-[22px] font-semibold text-primary"
            >
              {initials}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="font-display text-[28px] font-semibold leading-8 text-text-primary">{horse.name}</h1>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {horse.active ? null : (
                <StatusPill tone="muted">
                  {t(horseStatusLabelKey({ id: horse.id, active: horse.active, archivedAt: horse.archived_at }))}
                </StatusPill>
              )}
              {chips.map((c) => (
                <StatusPill key={c} tone="info">
                  {c}
                </StatusPill>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Glance label={`🗓 ${t('ux.glanceToday')}`} value={glance.todayMinutes > 0 ? t('ux.glanceRiddenMin').replace('{min}', String(glance.todayMinutes)) : t('ux.glanceNothingToday')} />
        <Glance label={`🏇 ${t('ux.glanceLastRide')}`} value={last} />
        <Glance label={`${glance.nextCare ? healthKindEmoji(glance.nextCare.kind) : '🩺'} ${t('ux.glanceNextCare')}`} value={care} />
        <Glance label={`📈 ${t('ux.glanceSessions')}`} value={t('ux.glanceTotal').replace('{n}', String(glance.sessionCount))} />
      </dl>
    </section>
  );
}

function Glance({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-surface-sunken px-4 py-3">
      <dt className="text-[12px] font-medium text-text-secondary">{label}</dt>
      <dd className="mt-1 text-[15px] font-semibold text-text-primary tabular">{value}</dd>
    </div>
  );
}
