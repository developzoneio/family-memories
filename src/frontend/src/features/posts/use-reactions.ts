import { useQuery } from '@tanstack/react-query';

import { listReactions } from '@/api/reactions';

export function reactionsKey(postId: string) {
  return ['posts', 'reactions', postId] as const;
}

/** Who chose what, asked for each time it is opened. */
export function useReactions(postId: string) {
  return useQuery({
    queryKey: reactionsKey(postId),
    queryFn: ({ signal }) => listReactions(postId, signal),
  });
}
