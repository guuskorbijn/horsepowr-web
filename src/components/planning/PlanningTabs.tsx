import { getServerT } from '@/i18n/server';
import { SegmentedNav } from '@/components/ui/Segmented';

/** Board / People switch under the planning header — the shared segmented control (UI Wave 1). */
export async function PlanningTabs({ active, week }: { active: 'board' | 'people'; week: string | null }) {
  const t = await getServerT();
  const suffix = week ? `?week=${week}` : '';
  return (
    <SegmentedNav
      className="mb-4"
      label={t('planning.title')}
      value={active}
      options={[
        { value: 'board', label: t('planning.tabBoard'), href: `/planning${suffix}` },
        { value: 'people', label: t('planning.tabPeople'), href: `/planning/people${suffix}` },
      ]}
    />
  );
}
