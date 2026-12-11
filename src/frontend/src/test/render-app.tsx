import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { onTestFinished } from 'vitest';

import { Providers } from '@/app/providers';
import { createQueryClient } from '@/app/query-client';
import { routes } from '@/app/routes';

import type { FakeApi } from './fake-api';
import { serve } from './server';

/** Opens the whole app at an address, in front of a simulated API. */
export function renderApp(path: string, api: FakeApi) {
  serve(api);
  window.history.replaceState(null, '', path);

  const user = userEvent.setup();
  const router = createBrowserRouter(routes);
  const queryClient = createQueryClient({ retryDelay: 0 });
  onTestFinished(() => {
    router.dispose();
    queryClient.clear();
  });

  const view = render(
    <Providers queryClient={queryClient}>
      <RouterProvider router={router} />
    </Providers>,
  );

  /** Everywhere the app could leave a code, a password or another person's data (NFR-403). */
  function readMemory() {
    return JSON.stringify([
      queryClient
        .getQueryCache()
        .getAll()
        .map((query) => [query.queryKey, query.state]),
      queryClient
        .getMutationCache()
        .getAll()
        .map((mutation) => mutation.state),
      Object.entries(localStorage),
      Object.entries(sessionStorage),
      document.cookie,
      window.location.href,
      window.history.state,
      document.documentElement.outerHTML,
    ]);
  }

  return { ...view, user, router, queryClient, readMemory };
}
