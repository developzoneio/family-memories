import type { ReactNode } from 'react';

import { Brand } from '@/components/layout/Brand';

type CenteredPageProps = {
  children: ReactNode;
};

/** A page outside the app, before anybody is signed in. */
export function CenteredPage({ children }: CenteredPageProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6 rounded-card border bg-card p-6">
        <Brand hasTagline />
        {children}
      </div>
    </main>
  );
}
