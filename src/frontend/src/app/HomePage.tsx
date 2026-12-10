import { useTranslation } from 'react-i18next';

import { ApiStatus } from '@/features/api-status';

export function HomePage() {
  const { t } = useTranslation();

  return (
    <section className="space-y-4 rounded-card border bg-card p-6">
      <h1 className="text-2xl font-bold">{t('home.title')}</h1>
      <p className="text-muted-foreground">{t('home.description')}</p>
      <ApiStatus />
    </section>
  );
}
