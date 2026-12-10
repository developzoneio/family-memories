import { useTranslation } from 'react-i18next';

import { NavList } from './NavList';

/** Navigation of the Mobile and Tablet classes; hidden from the Desktop class (LAY-03, LAY-04). */
export function BottomTabBar() {
  const { t } = useTranslation();

  return (
    <nav
      aria-label={t('nav.tabs')}
      className="sticky bottom-0 border-t bg-card pb-[env(safe-area-inset-bottom)] desktop:hidden"
    >
      <NavList layout="tabs" />
    </nav>
  );
}
