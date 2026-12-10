import { UsersRoundIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type BrandProps = {
  hasTagline?: boolean;
};

export function Brand({ hasTagline = false }: BrandProps) {
  const { t } = useTranslation();

  return (
    <div className="flex min-w-0 items-center gap-3">
      <UsersRoundIcon
        className="size-8 shrink-0 text-primary"
        aria-hidden="true"
      />
      <div className="min-w-0">
        <p className="font-bold">{t('app.name')}</p>
        {hasTagline === true && (
          <p className="text-sm text-muted-foreground">{t('app.tagline')}</p>
        )}
      </div>
    </div>
  );
}
