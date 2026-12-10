import { useEffect, useState } from 'react';

import { httpGet } from '@/api/http-client';

export type ApiStatusValue = 'checking' | 'available' | 'unavailable';

async function readApiStatus(signal: AbortSignal): Promise<ApiStatusValue> {
  try {
    const response = await httpGet('/api/health/ready', signal);

    return response.ok === true ? 'available' : 'unavailable';
  } catch {
    // A network error and a timeout mean the same to the user, and the details must not be displayed (SHL-05).
    return 'unavailable';
  }
}

/** Checks the API readiness once, when the component mounts. */
export function useApiStatus(): ApiStatusValue {
  const [status, setStatus] = useState<ApiStatusValue>('checking');

  useEffect(() => {
    const controller = new AbortController();

    void readApiStatus(controller.signal).then((result) => {
      if (controller.signal.aborted === false) {
        setStatus(result);
      }
    });

    return () => controller.abort();
  }, []);

  return status;
}
