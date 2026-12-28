import { z } from '@/lib/zod';

import { HttpError, httpGet, httpSend, readJson } from './http-client';

const comment = z.object({
  id: z.string(),
  author: z.string(),
  createdAt: z.string(),
  text: z.string(),
  canDelete: z.boolean(),
});
const commentList = z.object({ comments: z.array(comment) });

export type Comment = z.infer<typeof comment>;

/** The comments of a post, oldest first (FR-712). */
export async function listComments(
  postId: string,
  signal: AbortSignal,
): Promise<Comment[]> {
  const response = await httpGet(
    `/api/posts/${encodeURIComponent(postId)}/comments`,
    signal,
  );
  return (await readJson(response, commentList)).comments;
}

export type NewComment = {
  /** The same one when the request is repeated (DEC-705). */
  requestId: string;
  text: string;
};

/** Writes a comment. The same request ID with the same text answers with the comment that exists. */
export async function addComment(
  postId: string,
  { requestId, text }: NewComment,
): Promise<Comment> {
  return readJson(
    await httpSend(
      'POST',
      `/api/posts/${encodeURIComponent(postId)}/comments`,
      {
        requestId,
        text,
      },
    ),
    comment,
  );
}

/** Deletes a comment. One that is already gone counts as deleted, as a post does. */
export async function deleteComment(id: string) {
  try {
    await httpSend('DELETE', `/api/comments/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof HttpError === false || error.status !== 404) {
      throw error;
    }
  }
}

const refusalCodes = z.enum([
  'comment_empty',
  'comment_too_long',
  'request_reused',
]);

export type CommentProblem = z.infer<typeof refusalCodes> | 'connection';

/** What to tell the person about a comment that was not sent. */
export function getCommentProblem(error: unknown): CommentProblem {
  if (error instanceof HttpError) {
    const result = refusalCodes.safeParse(error.code);
    if (result.success) {
      return result.data;
    }
  }

  return 'connection';
}
