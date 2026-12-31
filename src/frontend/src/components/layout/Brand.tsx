import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

import { FamilyLogo } from './FamilyLogo';

type BrandProps = {
  hasTagline?: boolean;
  /** The place it takes less room in, where that has little for its size of text. */
  narrowsIn?: 'bar' | 'menu';
};

export function Brand({ hasTagline = false, narrowsIn }: BrandProps) {
  const { t } = useTranslation();

  return (
    <div className="flex min-w-0 items-center gap-3">
      <FamilyLogo
        className={cn(
          'size-8 shrink-0',
          narrowsIn === 'bar' && '@max-[18rem]:hidden',
          narrowsIn === 'menu' && '@max-[11rem]/menu:hidden',
        )}
      />
      <div className="min-w-0">
        <p
          className={cn(
            'font-bold',
            narrowsIn === 'bar' && '@max-[18rem]:w-min',
          )}
        >
          {t('app.name')}
        </p>
        {hasTagline === true && (
          <p className="text-sm text-muted-foreground">{t('app.tagline')}</p>
        )}
      </div>
    </div>
  );
}
