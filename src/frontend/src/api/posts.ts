import { z } from '@/lib/zod';

import { HttpError, httpGet, readJson } from './http-client';
import { photoSchema } from './photos';

const post = z.object({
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
const postPage = z.object({
  posts: z.array(post),
  next: z.string().nullable(),
});

export type Post = z.infer<typeof post>;
export type PostPage = z.infer<typeof postPage>;

/** Ten posts, newest first, after the post that `after` names, or the newest ones (DEC-704). */
export async function listPosts(
  after: string | null,
  signal: AbortSignal,
): Promise<PostPage> {
  const query = after === null ? '' : `?after=${encodeURIComponent(after)}`;
  return readJson(await httpGet(`/api/posts${query}`, signal), postPage);
}

export async function getPost(id: string, signal: AbortSignal): Promise<Post> {
  return readJson(
    await httpGet(`/api/posts/${encodeURIComponent(id)}`, signal),
    post,
  );
}

/** The post was deleted, or never existed. */
export function isPostGone(error: unknown): boolean {
  return error instanceof HttpError && error.status === 404;
}
