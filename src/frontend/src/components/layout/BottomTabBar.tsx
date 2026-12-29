import { useTranslation } from 'react-i18next';

import { NavList } from './NavList';

type BottomTabBarProps = {
  isAdmin: boolean;
};

/** Navigation of the Mobile and Tablet classes; hidden from the Desktop class (LAY-03, LAY-04). */
export function BottomTabBar({ isAdmin }: BottomTabBarProps) {
  const { t } = useTranslation();

  return (
    <nav
      aria-label={t('nav.tabs')}
      className="@container sticky bottom-0 border-t bg-card pb-[env(safe-area-inset-bottom)] desktop:hidden"
    >
      <NavList layout="tabs" isAdmin={isAdmin} />
    </nav>
  );
}
