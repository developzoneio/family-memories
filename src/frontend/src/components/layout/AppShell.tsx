import type { ReactNode } from 'react';

import { Avatar } from '@/components/Avatar';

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
        <header className="@container sticky top-0 z-10 flex h-14 items-center gap-1 border-b bg-card px-2 desktop:hidden">
          <MobileDrawer isAdmin={isAdmin} account={account} />
          {/*
            A long name gives way to the brand. With large text on a phone, the brand takes two lines without its picture,
            and at last the avatar leaves the bar: the menu has the name too. The bar keeps its height, which other parts of the
            page rely on.
          */}
          <div className="shrink-0">
            <Brand narrowsIn="bar" />
          </div>
          {/* On a phone the name would be cut, so only screen readers get it there */}
          <div className="ml-auto flex min-w-0 items-center gap-2 pr-2 pl-3">
            <p className="sr-only text-sm font-medium tablet:not-sr-only tablet:min-w-0 tablet:truncate">
              {userName}
            </p>
            <Avatar
              name={userName}
              size="small"
              className="@max-[12rem]:hidden"
            />
          </div>
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 p-4 tablet:p-6">
          {children}
        </main>
        <BottomTabBar isAdmin={isAdmin} />
      </div>
    </div>
  );
}
