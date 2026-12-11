import { QueryCache, QueryClient } from '@tanstack/react-query';

import { HttpError } from '@/api/http-client';
import { handleRefusal, SESSION_KEY } from '@/api/session-cache';

type QueryClientOptions = {
  /** The tests do not wait between two attempts. */
  retryDelay?: number;
};

// The API has decided, so asking again would not change anything
function isFinal(error: unknown) {
  return error instanceof HttpError && error.status < 500;
}

export function createQueryClient({ retryDelay }: QueryClientOptions = {}) {
  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        // The question who is signed in answers this itself
        if (query.queryKey[0] !== SESSION_KEY[0]) {
          void handleRefusal(queryClient, error);
        }
      },
    }),
    defaultOptions: {
      queries: {
        // Without a connection, say so instead of waiting for one
        networkMode: 'always',
        retry: (failureCount, error) =>
          failureCount < 1 && isFinal(error) === false,
        retryDelay,
      },
    },
  });

  return queryClient;
}
