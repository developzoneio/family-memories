import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { HomeScene } from './HomeScene';

type HomeBannerProps = {
  /** The title of the page. */
  children: ReactNode;
};

/**
 * The banner of Home, with the title of the page in it. With very large text on a phone only the title stays, so that
 * the composer is still on the first screen.
 */
export function HomeBanner({ children }: HomeBannerProps) {
  const { t } = useTranslation();

  return (
    <div className="@container/hero">
      <div className="relative flex min-h-34 flex-col justify-center overflow-hidden rounded-card bg-linear-to-b from-hero-sky via-hero-dusk via-48% to-hero-glow p-4 @max-[17rem]/hero:block @max-[17rem]/hero:min-h-0 @max-[17rem]/hero:rounded-none @max-[17rem]/hero:bg-none @max-[17rem]/hero:p-0 @min-[36rem]/hero:min-h-42 @min-[36rem]/hero:p-7">
        <HomeScene />
        <div className="relative max-w-34 text-xl/6.5 font-bold @max-[19rem]/hero:max-w-30 @max-[19rem]/hero:text-lg/6 @max-[17rem]/hero:max-w-none @max-[17rem]/hero:text-2xl @min-[36rem]/hero:max-w-none @min-[36rem]/hero:text-3xl">
          {children}
        </div>
        <p className="relative mt-1 max-w-37 text-[0.8125rem]/4.5 @max-[19rem]/hero:max-w-31 @max-[17rem]/hero:hidden @min-[36rem]/hero:mt-2 @min-[36rem]/hero:max-w-68 @min-[36rem]/hero:text-base">
          {t('posts.tagline')}
        </p>
      </div>
    </div>
  );
}
