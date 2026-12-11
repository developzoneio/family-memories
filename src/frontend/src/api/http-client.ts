import type { z } from '@/lib/zod';

type ApiPath = `/api/${string}`;

const REQUEST_TIMEOUT_MS = 10_000;

// The API refuses a change without it: pages of other sites cannot add it (SPEC-004 plan DEC-403).
const CHANGE_HEADER = 'X-Family-Memories';

/** The API answered that it did not do what was asked. Only the status is kept: an answer is never shown (INT-04). */
export class HttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`The API answered ${status}.`);
    this.name = 'HttpError';
    this.status = status;
  }
}

/** The API did not answer, or something else answered in its place, such as the sign-in page of a public network. */
export class ConnectionError extends Error {
  constructor() {
    super('The API could not be reached.');
    this.name = 'ConnectionError';
  }
}

/** Sends a read-only request. */
export function httpGet(path: ApiPath, signal: AbortSignal): Promise<Response> {
  return send(path, { method: 'GET', cache: 'no-store' }, signal);
}

/** Sends a request that changes something. */
export function httpSend(
  method: 'POST' | 'PATCH',
  path: ApiPath,
  body?: Record<string, string>,
): Promise<Response> {
  const headers: Record<string, string> = { [CHANGE_HEADER]: '1' };
  if (body === undefined) {
    return send(path, { method, headers });
  }

  headers['Content-Type'] = 'application/json';

  return send(path, { method, headers, body: JSON.stringify(body) });
}

/** Reads the content of an answer, and accepts it only in the expected form. */
export async function readJson<T>(
  response: Response,
  schema: z.ZodType<T>,
): Promise<T> {
  let content: unknown;
  try {
    content = await response.json();
  } catch {
    throw new ConnectionError();
  }

  const result = schema.safeParse(content);
  if (result.success === false) {
    throw new ConnectionError();
  }

  return result.data;
}

/**
 * Calls the API on the same origin (INT-01). This is the only module that calls `fetch` (STR-11).
 */
async function send(
  path: ApiPath,
  init: RequestInit,
  signal?: AbortSignal,
): Promise<Response> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      signal:
        signal === undefined ? timeout : AbortSignal.any([signal, timeout]),
    });
  } catch {
    throw new ConnectionError();
  }

  if (response.ok === false) {
    throw new HttpError(response.status);
  }

  return response;
}
