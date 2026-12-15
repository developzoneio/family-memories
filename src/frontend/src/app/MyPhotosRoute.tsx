import { useOutletContext } from 'react-router';

import type { Session } from '@/api/access';
import { MyPhotosPage } from '@/features/photos/MyPhotosPage';
import { EntryPage } from '@/features/session';

export function MyPhotosRoute() {
  const session = useOutletContext<Session | null>();
  return session === null ? <EntryPage /> : <MyPhotosPage />;
}
