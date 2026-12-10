type ApiPath = `/api/${string}`;

const REQUEST_TIMEOUT_MS = 10_000;

/**
 * Sends a read-only request to the API on the same origin (INT-01). This is the only module that calls `fetch`
 * (STR-11).
 */
export function httpGet(path: ApiPath, signal: AbortSignal): Promise<Response> {
  return fetch(path, {
    method: 'GET',
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
  });
}
