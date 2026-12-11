import type { ReactNode } from 'react';

import { BottomTabBar } from './BottomTabBar';
import { Brand } from './Brand';
import { MobileDrawer } from './MobileDrawer';
import { Sidebar } from './Sidebar';

type AppShellProps = {
  isAdmin: boolean;
  userName: string;
  /** The signed-in person and the way out, for the sidebar and the drawer. */
  account: ReactNode;
  children: ReactNode;
};

/** The one responsive shell: CSS breakpoints show the sidebar or the mobile navigation (STR-03). */
export function AppShell({
  isAdmin,
  userName,
  account,
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-dvh">
      <Sidebar isAdmin={isAdmin} account={account} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-1 border-b bg-card px-2 desktop:hidden">
          <MobileDrawer isAdmin={isAdmin} account={account} />
          {/* A long name gives way to the brand. */}
          <div className="shrink-0">
            <Brand />
          </div>
          <p className="ml-auto min-w-0 truncate pr-2 pl-3 text-sm font-medium">
            {userName}
          </p>
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 p-4 tablet:p-6">
          {children}
        </main>
        <BottomTabBar isAdmin={isAdmin} />
      </div>
    </div>
  );
}
