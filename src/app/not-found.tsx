import Link from 'next/link';
import { SearchX } from 'lucide-react';
import { EmptyState } from '@/components/ui/states';
import { getServerT } from '@/i18n/server';

/** A URL that matches no route (outside the app shell). */
export default async function NotFound() {
  const t = await getServerT();
  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center px-6">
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
    </main>
  );
}
