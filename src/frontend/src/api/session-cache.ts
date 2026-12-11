import { notifyManager, type QueryClient } from '@tanstack/react-query';

import { getSession, type Session } from './access';
import { HttpError } from './http-client';

export const SESSION_KEY = ['session'] as const;

/** Loads who is signed in. When it is now someone else, what the previous person saw is forgotten. */
export async function loadSession(
  queryClient: QueryClient,
  signal: AbortSignal,
): Promise<Session | null> {
  const before = queryClient.getQueryData<Session | null>(SESSION_KEY);
  const now = await getSession(signal);

  if (before?.name !== now?.name || before?.role !== now?.role) {
    forgetData(queryClient);
  }

  return now;
}

/** Records that someone entered, or left (`null`). The next person must not see what the previous one saw. */
export async function setSession(
  queryClient: QueryClient,
  session: Session | null,
): Promise<void> {
  // An answer still on its way belongs to the previous person
  await queryClient.cancelQueries();
  if (session !== null) {
    forgetData(queryClient);
    queryClient.setQueryData<Session | null>(SESSION_KEY, session);
    return;
  }

  // After the pages of the previous person are gone: one that is still shown would load its data again
  queryClient.setQueryData<Session | null>(SESSION_KEY, null);
  notifyManager.schedule(() => forgetData(queryClient));
}

/** Reacts to an API answer that concerns who is signed in: no session any more, or not the Admin. */
export async function handleRefusal(
  queryClient: QueryClient,
  error: unknown,
): Promise<void> {
  if (error instanceof HttpError === false) {
    return;
  }

  if (error.status === 401) {
    await setSession(queryClient, null);
  } else if (error.status === 403) {
    await queryClient.invalidateQueries({ queryKey: SESSION_KEY });
  }
}

function forgetData(queryClient: QueryClient) {
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== SESSION_KEY[0],
  });
}
