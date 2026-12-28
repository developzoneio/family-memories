import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import { getPost, isPostGone, type Post, type PostPage } from '@/api/posts';

import {
  findInTimeline,
  placeInTimeline,
  removeFromTimeline,
  TIMELINE_MONTHS_KEY,
} from './timeline-cache';

/** The posts of Home, part after part. */
export const POSTS_KEY = ['posts', 'list'] as const;

export function postKey(id: string) {
  return ['posts', 'one', id] as const;
}

/** The question about a post that is repeated while its photos are processed. */
export function liveKey(id: string) {
  return ['posts', 'live', id] as const;
}

function reloadKey(id: string) {
  return ['posts', 'reload', id] as const;
}

/**
 * Drops the questions about a post that are still on their way, before a change to it is shown: their answers may be
 * from before the change, and would undo it on the page.
 */
export async function cancelPostQuestions(
  queryClient: QueryClient,
  id: string,
) {
  const keys = [liveKey(id), reloadKey(id)];
  // The page of the post would wait for ever for its first answer
  const isOnItsPage = queryClient.getQueryData(postKey(id)) !== undefined;
  await Promise.all(
    [...keys, ...(isOnItsPage ? [postKey(id)] : [])].map((queryKey) =>
      queryClient.cancelQueries({ queryKey }),
    ),
  );
}

/**
 * Puts a newer copy of a post wherever the page shows it, without loading the list again: on Home, on its own page and
 * in the timeline, where a new date moves its photos to the right day.
 */
export function replacePost(queryClient: QueryClient, fresh: Post) {
  const before = findCachedPost(queryClient, fresh.id);
  queryClient.setQueryData<InfiniteData<PostPage>>(POSTS_KEY, (data) =>
    mapPages(data, (posts) =>
      posts.map((post) => (post.id === fresh.id ? fresh : post)),
    ),
  );
  queryClient.setQueryData<Post>(postKey(fresh.id), (copy) =>
    copy === undefined ? undefined : fresh,
  );
  placeInTimeline(queryClient, fresh);
  // A post that is asked for again because of its photos keeps its date, and so the months it is in
  if (before?.date !== fresh.date) {
    void queryClient.invalidateQueries({ queryKey: TIMELINE_MONTHS_KEY });
  }
}

/** Says on the cards of a post how many comments it has now. The timeline does not show it. */
export function setCommentCount(
  queryClient: QueryClient,
  id: string,
  commentCount: number,
) {
  // Each copy on its own: one of them may be older than the other
  const count = (post: Post) =>
    post.id === id && post.commentCount !== commentCount
      ? { ...post, commentCount }
      : post;
  queryClient.setQueryData<InfiniteData<PostPage>>(POSTS_KEY, (data) =>
    mapPages(data, (posts) => posts.map(count)),
  );
  queryClient.setQueryData<Post>(postKey(id), (copy) =>
    copy === undefined ? undefined : count(copy),
  );
}

/** Puts the person's own new post at the top of the loaded list at once, and in the timeline (plan §7). */
export function addPost(queryClient: QueryClient, made: Post) {
  placeInTimeline(queryClient, made);
  void queryClient.invalidateQueries({ queryKey: TIMELINE_MONTHS_KEY });

  queryClient.setQueryData<InfiniteData<PostPage>>(POSTS_KEY, (before) => {
    if (before === undefined) {
      return undefined;
    }

    const [first, ...rest] = before.pages;
    const others = (first?.posts ?? []).filter(({ id }) => id !== made.id);
    return {
      ...before,
      pages: [{ posts: [made, ...others], next: first?.next ?? null }, ...rest],
    };
  });
}

/** Takes a post that is gone out of the list; its own page finds out by asking again. */
export function removePost(queryClient: QueryClient, id: string) {
  queryClient.setQueryData<InfiniteData<PostPage>>(POSTS_KEY, (before) =>
    mapPages(before, (posts) => posts.filter((post) => post.id !== id)),
  );
  removeFromTimeline(queryClient, id);
  void queryClient.invalidateQueries({ queryKey: TIMELINE_MONTHS_KEY });
  void queryClient.invalidateQueries({ queryKey: postKey(id) });
}

/** Loads a post again after the API refused a change to it, so that the page shows what is true now. */
export async function reloadPost(queryClient: QueryClient, id: string) {
  try {
    await queryClient.fetchQuery({
      queryKey: reloadKey(id),
      queryFn: async ({ signal }) => {
        const fresh = await getPost(id, signal);
        replacePost(queryClient, fresh);
        return fresh;
      },
      gcTime: 0,
    });
  } catch (error) {
    // Without an answer, the page keeps what it has; the dialog that asked has already said so
    if (isPostGone(error)) {
      removePost(queryClient, id);
    }
  }
}

/** The copy of a post that the page already has, wherever it is. */
function findCachedPost(queryClient: QueryClient, id: string) {
  const own = queryClient.getQueryData<Post>(postKey(id));
  if (own !== undefined) {
    return own;
  }

  const home = queryClient.getQueryData<InfiniteData<PostPage>>(POSTS_KEY);
  for (const page of home?.pages ?? []) {
    const found = page.posts.find((post) => post.id === id);
    if (found !== undefined) {
      return found;
    }
  }

  return findInTimeline(queryClient, id);
}

function mapPages(
  data: InfiniteData<PostPage> | undefined,
  change: (posts: Post[]) => Post[],
): InfiniteData<PostPage> | undefined {
  if (data === undefined) {
    return undefined;
  }

  return {
    ...data,
    pages: data.pages.map((page) => ({ ...page, posts: change(page.posts) })),
  };
}
