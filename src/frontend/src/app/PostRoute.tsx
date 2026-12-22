import { useOutletContext } from 'react-router';

import type { Session } from '@/api/access';
import { PostPage } from '@/features/posts';
import { EntryPage } from '@/features/session';

export function PostRoute() {
  const session = useOutletContext<Session | null>();
  return session === null ? <EntryPage /> : <PostPage />;
}
