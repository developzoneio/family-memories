import { z } from '@/lib/zod';

import { httpGet, httpSend, readJson } from './http-client';
import { type Post, postSchema } from './posts';

/** The five reactions, in the order in which they are always shown (FR-714). */
export const REACTION_KINDS = ['heart', 'like', 'laugh', 'wow', 'sad'] as const;

export type ReactionKind = (typeof REACTION_KINDS)[number];

const reactionList = z.object({
  reactions: z.array(z.object({ name: z.string(), kind: z.string() })),
});

export type Reaction = z.infer<typeof reactionList>['reactions'][number];

/** Who chose what, by kind and then oldest first. */
export async function listReactions(
  postId: string,
  signal: AbortSignal,
): Promise<Reaction[]> {
  const response = await httpGet(
    `/api/posts/${encodeURIComponent(postId)}/reactions`,
    signal,
  );
  return (await readJson(response, reactionList)).reactions;
}

/** Sets the person's one reaction to a post, or removes it with `null`. The answer is the whole post. */
export async function saveReaction(
  postId: string,
  kind: ReactionKind | null,
): Promise<Post> {
  const path = `/api/posts/${encodeURIComponent(postId)}/reaction` as const;
  const response =
    kind === null
      ? await httpSend('DELETE', path)
      : await httpSend('PUT', path, { kind });
  return readJson(response, postSchema);
}
