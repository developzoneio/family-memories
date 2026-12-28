import {
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/react-query';

import { isPostGone, type Post } from '@/api/posts';
import { type ReactionKind, saveReaction } from '@/api/reactions';
import { handleRefusal } from '@/api/session-cache';

import { cancelPostQuestions, reloadPost, replacePost } from './post-cache';
import { withReaction } from './reaction-kinds';
import { reactionsKey } from './use-reactions';

/**
 * The person's reaction to a post. A choice shows at once, and goes back if it could not be saved. The choices for one
 * post are sent one after the other, so the last one counts, also when the person opens another page meanwhile
 * (plan §7).
 */
export function useReaction(post: Post, onPostGone: () => void) {
  const queryClient = useQueryClient();
  const mutationKey = ['reaction', post.id];

  // `useApiAction` runs one change and ignores the others meanwhile; here every tap must arrive, in order
  const { mutate, isError, variables } = useMutation({
    mutationKey,
    scope: { id: `reaction-${post.id}` },
    mutationFn: (kind: ReactionKind | null) => saveReaction(post.id, kind),
    // Without a connection, say so instead of waiting for one
    networkMode: 'always',
    // Not 0: while a choice waits for its turn, the library would look at it again without a pause
    gcTime: 1000,
    onSuccess: async (fresh) => {
      await cancelPostQuestions(queryClient, post.id);
      replacePost(queryClient, fresh);
      void queryClient.invalidateQueries({ queryKey: reactionsKey(post.id) });
    },
    onError: async (error) => {
      if (isPostGone(error)) {
        onPostGone();
        return;
      }

      await handleRefusal(queryClient, error);
      // After a lost answer, the choice may have been saved
      void reloadPost(queryClient, post.id);
    },
  });
  const waiting = useMutationState({
    filters: { mutationKey, exact: true, status: 'pending' },
    select: (mutation) => mutation.state.variables as ReactionKind | null,
  });

  const last = waiting.at(-1);
  return {
    /** With the choice that is being saved. */
    shown: last === undefined ? post : withReaction(post, last),
    hasFailed: isError && post.myReaction !== variables,
    choose: (kind: ReactionKind | null) => mutate(kind),
  };
}
