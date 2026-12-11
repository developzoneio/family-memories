import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Brand } from './Brand';
import { NavList } from './NavList';

type SidebarProps = {
  isAdmin: boolean;
  account: ReactNode;
};

/** Navigation of the Desktop class; hidden below it (LAY-02). */
export function Sidebar({ isAdmin, account }: SidebarProps) {
  const { t } = useTranslation();

  return (
    <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col gap-8 overflow-y-auto border-r px-4 py-6 desktop:flex">
      <div className="px-2">
        <Brand hasTagline />
      </div>
      <nav aria-label={t('nav.main')}>
        <NavList layout="rows" isAdmin={isAdmin} />
      </nav>
      <div className="mt-auto">{account}</div>
    </aside>
  );
}
