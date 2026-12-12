'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { ErrorState } from '@/components/ui/states';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/LocaleProvider';
import { log } from '@/lib/log';

/** Any page inside the shell that throws: calm, no stack, a way forward. */
export default function AppError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  const { t } = useTranslation();
  useEffect(() => {
    log.error('page error boundary', { message: error.message, digest: error.digest });
  }, [error]);
  return (
    <div className="mx-auto max-w-xl py-10">
      <ErrorState
        title={t('ux.errorTitle')}
        description={t('ux.errorBody')}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => unstable_retry()}>{t('ux.tryAgain')}</Button>
            <Link
              href="/"
              className="inline-flex h-[44px] items-center rounded-md border border-line-strong px-4 text-[15px] text-text-primary hover:bg-surface-muted"
            >
              {t('ux.backHome')}
            </Link>
          </div>
        }
      />
    </div>
  );
}
