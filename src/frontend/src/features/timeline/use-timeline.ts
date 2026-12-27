import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigationType } from 'react-router';

import { listTimeline } from '@/api/timeline';
import { timelineKey } from '@/features/posts';

/**
 * The photos of the timeline, twenty posts at a time, from a month or from the newest (DEC-706). Each starting point
 * has its own list. Opened from the menu, a link or the month dialog, a list starts again with its first part; going
 * back keeps what was loaded (plan §7), as Home does. The page holding this must be given a new key for each month,
 * so that this runs again.
 */
export function useTimeline(month: string | null) {
  const queryClient = useQueryClient();
  const navigationType = useNavigationType();

  // Once, before the list is read from the cache
  useState(() => {
    if (navigationType !== 'POP') {
      queryClient.removeQueries({ queryKey: timelineKey(month), exact: true });
    }
  });

  return useInfiniteQuery({
    queryKey: timelineKey(month),
    queryFn: ({ pageParam, signal }) => listTimeline(month, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.next,
    staleTime: Infinity,
  });
}
