import { useOutletContext } from 'react-router';

import type { Session } from '@/api/access';
import { HomePage } from '@/features/posts';
import { EntryPage } from '@/features/session';

export function HomeRoute() {
  const session = useOutletContext<Session | null>();

  return session === null ? (
    <EntryPage />
  ) : (
    <HomePage userName={session.name} />
  );
}
