import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';

import { server } from '@/test/server';

import { HttpError, httpSend } from './http-client';

type Received = { method: string; header: string | null; body: unknown };

function record(): Received[] {
  const received: Received[] = [];
  server.use(
    http.all('*/api/things/:id', async ({ request }) => {
      received.push({
        method: request.method,
        header: request.headers.get('X-Family-Memories'),
        body: await request.json(),
      });
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return received;
}

function refuse(response: () => Response) {
  server.use(http.all('*/api/things/:id', response));
}

async function catchError(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('The request was expected to fail.');
}

describe('changes', () => {
  it('sends PUT with the change header and its body', async () => {
    const received = record();
    await httpSend('PUT', '/api/things/1', { kind: 'heart' });
    expect(received).toEqual([
      { method: 'PUT', header: '1', body: { kind: 'heart' } },
    ]);
  });

  it('sends a body with a list as it is', async () => {
    const received = record();
    const body = { photoIds: ['a', 'b'], caption: null, count: 2 };
    await httpSend('POST', '/api/things/1', body);
    expect(received[0]?.body).toEqual(body);
  });
});

describe('refusals', () => {
  it('keeps the status and the code of a refusal', async () => {
    refuse(() =>
      HttpResponse.json(
        { status: 409, code: 'photo_changed', detail: 'invented' },
        { status: 409 },
      ),
    );
    const error = await catchError(httpSend('DELETE', '/api/things/1'));
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 409, code: 'photo_changed' });
    expect(JSON.stringify(error)).not.toContain('invented');
  });

  it.each([
    ['HTML', () => HttpResponse.html('<p>Wi-Fi</p>', { status: 403 })],
    ['no body', () => new HttpResponse(null, { status: 403 })],
    [
      'a code that is not text',
      () => HttpResponse.json({ code: 7 }, { status: 403 }),
    ],
  ])('has no code when the refusal has %s', async (_, response) => {
    refuse(response);
    const error = await catchError(httpSend('DELETE', '/api/things/1'));
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 403, code: undefined });
  });
});
