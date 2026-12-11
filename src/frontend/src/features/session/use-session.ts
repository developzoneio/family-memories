import { useQuery } from '@tanstack/react-query';

import { loadSession, SESSION_KEY } from '@/api/session-cache';

/**
 * Who is signed in: `undefined` while that is unknown, `null` for nobody. It is asked again when the person returns to
 * the tab, so that a revoked person does not keep looking at the app.
 */
export function useSession() {
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: ({ client, signal }) => loadSession(client, signal),
  });
}
