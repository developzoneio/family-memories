import { useQuery, useQueryClient } from '@tanstack/react-query';

import { getPost, isPostGone, type Post } from '@/api/posts';

import { removePost, replacePost } from './post-cache';

const POLL_INTERVAL_MS = 3000;

/**
 * Asks again for a post every 3 seconds while one of its photos is being processed, and only for that post (plan §7).
 * The newer copy replaces the one on the page, so the photo appears without a reload (FR-704).
 */
export function useLivePost(post: Post) {
  const queryClient = useQueryClient();
  const hasPhotosInProgress = post.photos.some(
    (photo) => photo.state === 'Processing',
  );

  useQuery({
    queryKey: ['posts', 'live', post.id],
    queryFn: async ({ signal }) => {
      try {
        const fresh = await getPost(post.id, signal);
        replacePost(queryClient, fresh);
        return fresh;
      } catch (error) {
        if (isPostGone(error)) {
          removePost(queryClient, post.id);
          return null;
        }

        throw error;
      }
    },
    enabled: hasPhotosInProgress,
    // The copy on the page counts as fresh, so the first question waits 3 seconds too
    initialData: post,
    staleTime: Infinity,
    gcTime: 0,
    refetchInterval: POLL_INTERVAL_MS,
    retry: false,
  });
}
