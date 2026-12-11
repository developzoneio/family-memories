import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';

import { CenteredPage } from './CenteredPage';

type ConnectionProblemPageProps = {
  isRetrying: boolean;
  onRetry: () => void;
};

/** Without an answer from the API nobody knows who is signed in, so this must not look like being signed out. */
export function ConnectionProblemPage({
  isRetrying,
  onRetry,
}: ConnectionProblemPageProps) {
  const { t } = useTranslation();

  return (
    <CenteredPage>
      <div className="space-y-2">
        <h1 className="text-2xl font-bold">{t('session.offlineTitle')}</h1>
        <p className="text-lg text-muted-foreground">
          {t('session.offlineDescription')}
        </p>
      </div>
      <Button type="button" size="lg" className="w-full" onClick={onRetry}>
        {isRetrying === true ? t('session.retrying') : t('session.retry')}
      </Button>
    </CenteredPage>
  );
}
