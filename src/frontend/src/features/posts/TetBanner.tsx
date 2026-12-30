import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { TetScene } from './TetScene';

type TetBannerProps = {
  /** The title of the page. */
  children: ReactNode;
};

/**
 * The greeting for Tết 2027 above the title of Home. With very large text on a phone only the words stay, so that the
 * composer is still on the first screen.
 */
export function TetBanner({ children }: TetBannerProps) {
  const { t } = useTranslation();

  return (
    <div className="@container/tet">
      <div className="relative flex min-h-34 flex-col justify-center overflow-hidden rounded-card bg-tet p-4 text-tet-title @max-[14rem]/tet:block @max-[14rem]/tet:min-h-0 @max-[14rem]/tet:rounded-none @max-[14rem]/tet:bg-transparent @max-[14rem]/tet:p-0 @max-[14rem]/tet:text-foreground @min-[30rem]/tet:min-h-40 @min-[30rem]/tet:p-6">
        <TetScene />
        <p className="relative max-w-36 font-tet text-3xl/9.5 font-bold text-tet-gold @max-[19rem]/tet:max-w-32 @max-[19rem]/tet:text-[1.625rem]/8.5 @max-[14rem]/tet:max-w-none @max-[14rem]/tet:font-sans @max-[14rem]/tet:text-sm/4.5 @max-[14rem]/tet:font-normal @max-[14rem]/tet:text-tet @min-[30rem]/tet:max-w-none @min-[30rem]/tet:text-[2.75rem]/14">
          {t('tet.greeting')}
        </p>
        <div className="relative mt-1 max-w-40 text-[0.9375rem]/5.5 font-semibold @max-[19rem]/tet:max-w-30 @max-[14rem]/tet:mt-0 @max-[14rem]/tet:max-w-none @max-[14rem]/tet:text-2xl @max-[14rem]/tet:font-bold @min-[30rem]/tet:max-w-none @min-[30rem]/tet:text-lg/5.5">
          {children}
        </div>
      </div>
    </div>
  );
}
