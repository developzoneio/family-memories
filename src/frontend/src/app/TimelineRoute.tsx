import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router';

import type { Session } from '@/api/access';
import { EntryPage } from '@/features/session';

// The page and its list library are loaded the first time the timeline is opened, not with the app
const TimelinePage = lazy(() =>
  import('@/features/timeline').then(({ TimelinePage: page }) => ({
    default: page,
  })),
);

export function TimelineRoute() {
  const { t } = useTranslation();
  const session = useOutletContext<Session | null>();

  return session === null ? (
    <EntryPage />
  ) : (
    <Suspense fallback={<p role="status">{t('timeline.loading')}</p>}>
      <TimelinePage />
    </Suspense>
  );
}
