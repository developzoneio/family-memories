import { useQuery } from '@tanstack/react-query';

import { getPost } from '@/api/posts';

import { postKey } from './post-cache';

/** One post, for its own address. */
export function usePost(id: string) {
  return useQuery({
    queryKey: postKey(id),
    queryFn: ({ signal }) => getPost(id, signal),
  });
}
