import type { CommentProblem } from '@/api/comments';

/** What the person has written and not sent yet. It outlives the form, which goes when the comments are closed. */
export type CommentDraft = {
  text: string;
  /** Kept after a lost answer, so that repeating the request makes no second comment (DEC-705). */
  requestId: string | null;
  problem: CommentProblem | null;
};

export const EMPTY_DRAFT: CommentDraft = {
  text: '',
  requestId: null,
  problem: null,
};
