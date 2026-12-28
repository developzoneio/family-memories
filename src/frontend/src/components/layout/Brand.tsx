import { UsersRoundIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

type BrandProps = {
  hasTagline?: boolean;
  /** Takes less room where the container around it has little for its size of text. */
  isNarrowing?: boolean;
};

export function Brand({ hasTagline = false, isNarrowing = false }: BrandProps) {
  const { t } = useTranslation();

  return (
    <div className="flex min-w-0 items-center gap-3">
      <UsersRoundIcon
        className={cn(
          'size-8 shrink-0 text-primary',
          isNarrowing && '@max-[18rem]:hidden',
        )}
        aria-hidden="true"
      />
      <div className="min-w-0">
        <p className={cn('font-bold', isNarrowing && '@max-[18rem]:w-min')}>
          {t('app.name')}
        </p>
        {hasTagline === true && (
          <p className="text-sm text-muted-foreground">{t('app.tagline')}</p>
        )}
      </div>
    </div>
  );
}
