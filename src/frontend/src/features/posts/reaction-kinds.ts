import type { Post } from '@/api/posts';
import { REACTION_KINDS, type ReactionKind } from '@/api/reactions';

/** Always next to the name of the reaction, or hidden from a screen reader (NFR-707). */
export const REACTION_EMOJI: Record<ReactionKind, string> = {
  heart: '❤️',
  like: '👍',
  laugh: '😂',
  wow: '😮',
  sad: '😢',
};

/** The person's own reaction. */
export function findOwnReaction({ myReaction }: Post): ReactionKind | null {
  return REACTION_KINDS.find((kind) => kind === myReaction) ?? null;
}

/** The reactions that someone chose, in their fixed order, with how many there are. */
export function countReactions({ reactions }: Post) {
  return REACTION_KINDS.map((kind) => ({
    kind,
    count: reactions[kind] ?? 0,
  })).filter(({ count }) => count > 0);
}

/** The post as it will be once the person's choice is saved. */
export function withReaction(post: Post, chosen: ReactionKind | null): Post {
  const reactions = { ...post.reactions };
  if (post.myReaction !== null) {
    reactions[post.myReaction] = (reactions[post.myReaction] ?? 1) - 1;
  }
  if (chosen !== null) {
    reactions[chosen] = (reactions[chosen] ?? 0) + 1;
  }

  return { ...post, reactions, myReaction: chosen };
}
