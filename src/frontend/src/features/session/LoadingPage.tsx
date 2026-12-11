import { useTranslation } from 'react-i18next';

import { CenteredPage } from './CenteredPage';

export function LoadingPage() {
  const { t } = useTranslation();

  return (
    <CenteredPage>
      <p role="status" className="text-muted-foreground">
        {t('session.loading')}
      </p>
    </CenteredPage>
  );
}
