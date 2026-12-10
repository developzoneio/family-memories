import type { ReactNode } from 'react';

import { BottomTabBar } from './BottomTabBar';
import { Brand } from './Brand';
import { MobileDrawer } from './MobileDrawer';
import { Sidebar } from './Sidebar';

type AppShellProps = {
  children: ReactNode;
};

/** The one responsive shell: CSS breakpoints show the sidebar or the mobile navigation (STR-03). */
export function AppShell({ children }: AppShellProps) {
  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-1 border-b bg-card px-2 desktop:hidden">
          <MobileDrawer />
          <Brand />
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 p-4 tablet:p-6">
          {children}
        </main>
        <BottomTabBar />
      </div>
    </div>
  );
}
