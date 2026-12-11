import { useOutletContext } from 'react-router';

import type { Session } from '@/api/access';
import { EntryPage } from '@/features/session';

import { HomePage } from './HomePage';

export function HomeRoute() {
  const session = useOutletContext<Session | null>();

  return session === null ? <EntryPage /> : <HomePage />;
}
