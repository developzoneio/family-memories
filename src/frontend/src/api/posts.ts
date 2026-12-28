import { z } from '@/lib/zod';

import { HttpError, httpGet, httpSend, readJson } from './http-client';
import { photoSchema } from './photos';

export const postSchema = z.object({
  id: z.string(),
  author: z.string(),
  isAuthorRevoked: z.boolean().nullable(),
  createdAt: z.string(),
  // A day without a time, `yyyy-MM-dd`, in Vietnam (plan §4)
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  caption: z.string().nullable(),
  isEdited: z.boolean(),
  photos: z.array(photoSchema),
  commentCount: z.number().int().nonnegative(),
  reactions: z.record(z.string(), z.number().int().nonnegative()),
  myReaction: z.string().nullable(),
  canEdit: z.boolean(),
  canDelete: z.boolean(),
});
export const postPageSchema = z.object({
  posts: z.array(postSchema),
  next: z.string().nullable(),
});

export type Post = z.infer<typeof postSchema>;
export type PostPage = z.infer<typeof postPageSchema>;

/** Ten posts, newest first, after the post that `after` names, or the newest ones (DEC-704). */
export async function listPosts(
  after: string | null,
  signal: AbortSignal,
): Promise<PostPage> {
  const query = after === null ? '' : `?after=${encodeURIComponent(after)}`;
  return readJson(await httpGet(`/api/posts${query}`, signal), postPageSchema);
}

export async function getPost(id: string, signal: AbortSignal): Promise<Post> {
  return readJson(
    await httpGet(`/api/posts/${encodeURIComponent(id)}`, signal),
    postSchema,
  );
}

export type NewPost = {
  /** The same one when the request is repeated (DEC-705). */
  requestId: string;
  photoIds: string[];
  caption: string | null;
  /** Only if the person chose one. */
  date: string | null;
};

/** Makes a post. The same request ID with the same content answers with the post that exists. */
export async function createPost({
  requestId,
  photoIds,
  caption,
  date,
}: NewPost): Promise<Post> {
  const body: Record<string, string | string[]> = { requestId, photoIds };
  if (caption !== null) {
    body.caption = caption;
  }
  if (date !== null) {
    body.date = date;
  }

  return readJson(await httpSend('POST', '/api/posts', body), postSchema);
}

const postRefusalCodes = z.enum([
  'post_photos_invalid',
  'caption_too_long',
  'date_in_future',
  'photos_unavailable',
  'request_reused',
]);

export type PostProblem = z.infer<typeof postRefusalCodes> | 'connection';

/** What to tell the person about a post that was not made. Anything without a known code is a connection problem. */
export function getPostProblem(error: unknown): PostProblem {
  if (error instanceof HttpError) {
    const result = postRefusalCodes.safeParse(error.code);
    if (result.success) {
      return result.data;
    }
  }

  return 'connection';
}

/** Gives a post a new caption and date; both replace what it has (FR-707). */
export async function changePost(
  id: string,
  { date, caption }: { date: string; caption: string | null },
): Promise<Post> {
  const body = { date, caption };
  return readJson(
    await httpSend('PATCH', `/api/posts/${encodeURIComponent(id)}`, body),
    postSchema,
  );
}

/** Deletes a post. One that is already gone counts as deleted (plan §5). */
export async function deletePost(id: string, photos: 'keep' | 'delete') {
  try {
    await httpSend(
      'DELETE',
      `/api/posts/${encodeURIComponent(id)}?photos=${photos}`,
    );
  } catch (error) {
    if (isPostGone(error) === false) {
      throw error;
    }
  }
}

const changeRefusalCodes = z.enum([
  'caption_too_long',
  'date_in_future',
  'author_has_access',
]);

export type ChangeProblem = z.infer<typeof changeRefusalCodes> | 'connection';

/** What to tell the person about a post that was not changed or deleted. */
export function getChangeProblem(error: unknown): ChangeProblem {
  if (error instanceof HttpError) {
    const result = changeRefusalCodes.safeParse(error.code);
    if (result.success) {
      return result.data;
    }
  }

  return 'connection';
}

/** The API refused the request, so nothing was saved and repeating it would not help. */
export function isDefiniteRefusal(error: unknown): boolean {
  return error instanceof HttpError && error.status < 500;
}

/** The post was deleted, or never existed. */
export function isPostGone(error: unknown): boolean {
  return error instanceof HttpError && error.status === 404;
}
