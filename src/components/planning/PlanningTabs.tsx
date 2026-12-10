import Link from 'next/link';
import { getServerT } from '@/i18n/server';
import { cn } from '@/lib/cn';

/** Board / People switch under the planning header. */
export async function PlanningTabs({ active, week }: { active: 'board' | 'people'; week: string | null }) {
  const t = await getServerT();
  const suffix = week ? `?week=${week}` : '';
  const tab = (key: 'board' | 'people', href: string, label: string) => (
    <Link
      href={`${href}${suffix}`}
      aria-current={active === key ? 'page' : undefined}
      className={cn(
        'rounded-md px-3 py-1.5 text-[13px] font-medium',
        active === key ? 'bg-surface-muted text-text-primary' : 'text-text-secondary hover:text-text-primary',
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav className="mb-4 flex gap-1" aria-label={t('planning.title')}>
      {tab('board', '/planning', t('planning.tabBoard'))}
      {tab('people', '/planning/people', t('planning.tabPeople'))}
    </nav>
  );
}
