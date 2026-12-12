import Link from 'next/link';
import { SearchX } from 'lucide-react';
import { EmptyState } from '@/components/ui/states';
import { getServerT } from '@/i18n/server';

/** notFound() inside the shell: a horse or session that is gone or not yours. */
export default async function AppNotFound() {
  const t = await getServerT();
  return (
    <div className="mx-auto max-w-xl py-10">
      <EmptyState
        icon={<SearchX size={24} />}
        title={t('ux.notFoundTitle')}
        description={t('ux.notFoundBody')}
        action={
          <Link
            href="/"
            className="inline-flex h-[44px] items-center rounded-md bg-primary px-4 text-[15px] font-medium text-on-primary hover:bg-primary-hover"
          >
            {t('ux.backHome')}
          </Link>
        }
      />
    </div>
  );
}
