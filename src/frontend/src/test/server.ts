import { http, HttpResponse } from 'msw/http';
import { setupServer } from 'msw/node';

import type { FakeApi } from './fake-api';

export const server = setupServer();

/** Lets the component under test talk to a simulated API. */
export function serve(api: FakeApi) {
  server.use(
    http.all('*/api/*', async ({ request }) => {
      const answer = await api.answer({
        method: request.method,
        path: new URL(request.url).pathname,
        query: new URL(request.url).search,
        headers: Object.fromEntries(request.headers),
        body: request.method === 'GET' ? null : await request.text(),
      });

      if (answer === 'no connection') {
        return HttpResponse.error();
      }

      if (answer.body === undefined) {
        return new HttpResponse(null, { status: answer.status });
      }

      return typeof answer.body === 'string'
        ? HttpResponse.html(answer.body, { status: answer.status })
        : new HttpResponse(JSON.stringify(answer.body), {
            status: answer.status,
            headers: { 'Content-Type': 'application/json' },
          });
    }),
  );
}
