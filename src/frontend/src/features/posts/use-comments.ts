import {
  type QueryClient,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { type Comment, listComments } from '@/api/comments';

import { cancelPostQuestions, setCommentCount } from './post-cache';

function commentsKey(postId: string) {
  return ['posts', 'comments', postId] as const;
}

/** The comments of a post, asked for each time they are opened. The post then says how many there are. */
export function useComments(postId: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: commentsKey(postId),
    queryFn: async ({ signal }) => {
      const comments = await listComments(postId, signal);
      setCommentCount(queryClient, postId, comments.length);
      return comments;
    },
  });
}

/**
 * Shows a change to the comments at once, and then asks for them again: others may have written meanwhile. An answer
 * that is still on its way does not know the change, so it is dropped.
 */
export async function changeComments(
  queryClient: QueryClient,
  postId: string,
  change: (comments: Comment[]) => Comment[],
) {
  const queryKey = commentsKey(postId);
  await Promise.all([
    queryClient.cancelQueries({ queryKey }),
    cancelPostQuestions(queryClient, postId),
  ]);
  const before = queryClient.getQueryData<Comment[]>(queryKey);
  if (before !== undefined) {
    const after = change(before);
    queryClient.setQueryData(queryKey, after);
    setCommentCount(queryClient, postId, after.length);
  }
  void queryClient.invalidateQueries({ queryKey });
}
