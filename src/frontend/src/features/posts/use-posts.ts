import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigationType } from 'react-router';

import { listPosts } from '@/api/posts';

import { POSTS_KEY } from './post-cache';

/**
 * The posts of Home, newest first, ten at a time (DEC-704). Opened from the menu or a link, Home starts with the
 * newest posts; going back keeps the posts that were loaded (plan §7). They are not loaded again by themselves: posts
 * of others appear when Home is opened again.
 */
export function usePosts() {
  const queryClient = useQueryClient();
  const navigationType = useNavigationType();

  // Once, before the list is read from the cache
  useState(() => {
    if (navigationType !== 'POP') {
      queryClient.removeQueries({ queryKey: POSTS_KEY, exact: true });
    }
  });

  return useInfiniteQuery({
    queryKey: POSTS_KEY,
    queryFn: ({ pageParam, signal }) => listPosts(pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.next,
    staleTime: Infinity,
  });
}
