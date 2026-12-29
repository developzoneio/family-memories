import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { cn } from '@/lib/utils';

import { navItems } from './nav-items';

type NavListProps = {
  /** `rows` for the sidebar and the drawer, `tabs` for the bottom tab bar. */
  layout: 'rows' | 'tabs';
  isAdmin: boolean;
  onNavigate?: () => void;
};

// Large text on a phone leaves the tab bar less than 16rem. There, a tab is at least as wide as its longest word, and
// the badge takes more than one line, so that nothing covers the tab next to it. The text stops growing where the five
// tabs of the Admin would no longer fit on the screen.
const LIST_CLASSES = {
  rows: 'space-y-1',
  tabs: 'grid auto-cols-fr grid-flow-col @max-[16rem]:auto-cols-[minmax(min-content,1fr)]',
};

const ITEM_CLASSES = {
  rows: 'flex min-h-12 w-full items-center gap-2.5 rounded-control px-3 text-left',
  tabs: 'flex h-full min-h-16 w-full flex-col items-center justify-start gap-1 px-1 py-2 text-center text-xs leading-tight @max-[16rem]:gap-0.5 @max-[16rem]:px-0.5 @max-[16rem]:py-0.5 @max-[16rem]:text-[min(0.75rem,6cqi)] @max-[16rem]:leading-tight',
};

// In a row, the badge goes below the name where both do not fit on one line
const PLACEHOLDER_CLASSES = {
  rows: 'flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1',
  tabs: 'contents',
};

const BADGE_CLASSES = {
  rows: 'ml-auto px-1.5 py-0.5 text-xs',
  tabs: 'shrink-0 px-1.5 text-[0.6875rem] leading-4 whitespace-nowrap @max-[16rem]:px-1 @max-[16rem]:text-[min(0.6875rem,5.5cqi)] @max-[16rem]:leading-tight @max-[16rem]:whitespace-normal',
};

export function NavList({ layout, isAdmin, onNavigate }: NavListProps) {
  const { t } = useTranslation();
  const items = navItems.filter(
    (item) => item.isForAdminOnly === false || isAdmin === true,
  );

  return (
    <ul className={LIST_CLASSES[layout]}>
      {items.map((item) => (
        <li key={item.labelKey}>
          {item.isPlaceholder === true ? (
            <button
              type="button"
              disabled
              className={cn(ITEM_CLASSES[layout], 'text-muted-foreground')}
            >
              <item.icon className="size-5 shrink-0" aria-hidden="true" />
              <span className={PLACEHOLDER_CLASSES[layout]}>
                <span>{t(item.labelKey)}</span>{' '}
                <span
                  className={cn(
                    'rounded-control bg-warm font-medium text-foreground',
                    BADGE_CLASSES[layout],
                  )}
                >
                  {t('nav.comingSoon')}
                </span>
              </span>
            </button>
          ) : (
            <NavLink
              to={item.route}
              end
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  ITEM_CLASSES[layout],
                  'font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset',
                  isActive === true && 'text-primary',
                  isActive === true && layout === 'rows' && 'bg-accent',
                )
              }
            >
              <item.icon className="size-5 shrink-0" aria-hidden="true" />
              <span>{t(item.labelKey)}</span>
            </NavLink>
          )}
        </li>
      ))}
    </ul>
  );
}
