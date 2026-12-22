import type { z } from '@/lib/zod';

type ApiPath = `/api/${string}`;

const REQUEST_TIMEOUT_MS = 10_000;
const UPLOAD_TIMEOUT_MS = 10 * 60_000;

// The API refuses a change without it: pages of other sites cannot add it (SPEC-004 plan DEC-403).
const CHANGE_HEADER = 'X-Family-Memories';

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/** The API refused a request. Only the status and a recognized code reach the UI (INT-04). */
export class HttpError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, code?: string) {
    super(`The API answered ${status}.`);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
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
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: ApiPath,
  body?: Record<string, JsonValue>,
): Promise<Response> {
  const headers: Record<string, string> = { [CHANGE_HEADER]: '1' };
  if (body === undefined) {
    return send(path, { method, headers });
  }

  headers['Content-Type'] = 'application/json';

  return send(path, { method, headers, body: JSON.stringify(body) });
}

/** Sends one multipart upload, with a separate timeout to allow a full photo on a slow connection. */
export function httpUpload<T>(
  path: ApiPath,
  form: FormData,
  schema: z.ZodType<T>,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new ConnectionError());
      return;
    }

    const request = new XMLHttpRequest();
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(
          Math.min(100, Math.floor((event.loaded / event.total) * 100)),
        );
      }
    });
    request.open('POST', path);
    request.setRequestHeader(CHANGE_HEADER, '1');
    request.responseType = 'json';
    request.timeout = UPLOAD_TIMEOUT_MS;

    const abort = () => request.abort();
    const fail = () => reject(new ConnectionError());
    request.addEventListener('loadend', () =>
      signal.removeEventListener('abort', abort),
    );
    request.addEventListener('error', fail);
    request.addEventListener('abort', fail);
    request.addEventListener('timeout', fail);
    request.addEventListener('load', () => {
      const content: unknown = request.response;
      if (request.status < 200 || request.status >= 300) {
        reject(new HttpError(request.status, readCode(content)));
        return;
      }

      const result = schema.safeParse(content);
      if (result.success) {
        resolve(result.data);
      } else {
        fail();
      }
    });
    signal.addEventListener('abort', abort, { once: true });
    request.send(form);
  });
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
    throw new HttpError(response.status, await readRefusalCode(response));
  }

  return response;
}

/** The code of a refusal, when its content is Problem Details with one. Anything else of the content is dropped. */
async function readRefusalCode(
  response: Response,
): Promise<string | undefined> {
  try {
    return readCode(await response.json());
  } catch {
    return undefined;
  }
}

function readCode(content: unknown): string | undefined {
  return typeof content === 'object' &&
    content !== null &&
    'code' in content &&
    typeof content.code === 'string'
    ? content.code
    : undefined;
}
