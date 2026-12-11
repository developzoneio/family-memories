import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { handleRefusal } from './session-cache';

type Reactions<T> = {
  onSuccess: (result: T) => void | Promise<void>;
  onFailure?: (error: unknown) => void;
};

/**
 * Runs one change at a time. It replaces `useMutation`, which keeps what was sent and received in its cache: codes and
 * passwords must not stay there (NFR-403).
 */
export function useApiAction() {
  const queryClient = useQueryClient();
  const isRunningRef = useRef(false);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function run<T>(
    action: () => Promise<T>,
    { onSuccess, onFailure }: Reactions<T>,
  ): Promise<void> {
    if (isRunningRef.current === true) {
      return;
    }

    isRunningRef.current = true;
    setIsRunning(true);
    setError(null);
    try {
      await onSuccess(await action());
    } catch (failure) {
      setError(failure);
      onFailure?.(failure);
      await handleRefusal(queryClient, failure);
    } finally {
      isRunningRef.current = false;
      setIsRunning(false);
    }
  }

  return { run, isRunning, error };
}
