import { Navigate, useOutletContext } from 'react-router';

import type { Session } from '@/api/access';
import { PeoplePage } from '@/features/people';
import { AdminSignInPage } from '@/features/session';

export function AdminRoute() {
  const session = useOutletContext<Session | null>();

  if (session === null) {
    return <AdminSignInPage />;
  }

  return session.role === 'Admin' ? (
    <PeoplePage />
  ) : (
    <Navigate to="/" replace />
  );
}
