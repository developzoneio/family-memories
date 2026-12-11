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

const ITEM_CLASSES = {
  rows: 'flex min-h-12 w-full items-center gap-2.5 rounded-control px-3 text-left',
  tabs: 'flex h-full min-h-16 w-full flex-col items-center justify-start gap-1 px-1 py-2 text-center text-xs leading-tight',
};

const BADGE_CLASSES = {
  rows: 'ml-auto px-1.5 py-0.5 text-xs',
  tabs: 'px-1.5 text-[0.6875rem] leading-4',
};

export function NavList({ layout, isAdmin, onNavigate }: NavListProps) {
  const { t } = useTranslation();
  const items = navItems.filter(
    (item) => item.isForAdminOnly === false || isAdmin === true,
  );

  return (
    <ul
      className={
        layout === 'rows' ? 'space-y-1' : 'grid auto-cols-fr grid-flow-col'
      }
    >
      {items.map((item) => (
        <li key={item.labelKey}>
          {item.isPlaceholder === true ? (
            <button
              type="button"
              disabled
              className={cn(ITEM_CLASSES[layout], 'text-muted-foreground')}
            >
              <item.icon className="size-5 shrink-0" aria-hidden="true" />
              <span>{t(item.labelKey)}</span>{' '}
              <span
                className={cn(
                  'shrink-0 rounded-pill bg-warm font-medium whitespace-nowrap text-foreground',
                  BADGE_CLASSES[layout],
                )}
              >
                {t('nav.comingSoon')}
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
