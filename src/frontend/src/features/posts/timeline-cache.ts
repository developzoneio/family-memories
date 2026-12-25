import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import type { Post, PostPage } from '@/api/posts';

/** The loaded parts of the timeline: one query for the newest photos, and one for each month that was jumped to. */
export const TIMELINE_KEY = ['timeline', 'list'] as const;
/** The months that have photos, for "Đến tháng…". */
export const TIMELINE_MONTHS_KEY = ['timeline', 'months'] as const;

/** The list that starts at a month `yyyy-MM`, or at the newest photos. */
export function timelineKey(month: string | null) {
  return [...TIMELINE_KEY, month ?? 'latest'] as const;
}

type Placed = Pick<Post, 'date' | 'id'>;

/** Where a post is in the timeline: by its date and then its ID, both newest first (DEC-706). Negative if `a` is first. */
export function compareInTimeline(a: Placed, b: Placed): number {
  if (a.date !== b.date) {
    return a.date > b.date ? -1 : 1;
  }
  if (a.id !== b.id) {
    return a.id > b.id ? -1 : 1;
  }

  return 0;
}

/** Puts a post at its place in every loaded timeline, or takes it out of those that cannot hold it. */
export function placeInTimeline(queryClient: QueryClient, post: Post) {
  for (const [key, data] of queryClient.getQueriesData<InfiniteData<PostPage>>({
    queryKey: TIMELINE_KEY,
  })) {
    if (data !== undefined) {
      const month = key[2] === 'latest' ? null : String(key[2]);
      queryClient.setQueryData(key, place(data, post, month));
    }
  }
}

/** Takes a post that is gone out of every loaded timeline. */
export function removeFromTimeline(queryClient: QueryClient, id: string) {
  for (const [key, data] of queryClient.getQueriesData<InfiniteData<PostPage>>({
    queryKey: TIMELINE_KEY,
  })) {
    if (data !== undefined) {
      queryClient.setQueryData(key, withoutPost(data, id));
    }
  }
}

/** A copy of a post that any loaded list holds, to see what changed. */
export function findInTimeline(queryClient: QueryClient, id: string) {
  for (const [, data] of queryClient.getQueriesData<InfiniteData<PostPage>>({
    queryKey: TIMELINE_KEY,
  })) {
    for (const page of data?.pages ?? []) {
      const found = page.posts.find((post) => post.id === id);
      if (found !== undefined) {
        return found;
      }
    }
  }

  return undefined;
}

function place(
  data: InfiniteData<PostPage>,
  post: Post,
  month: string | null,
): InfiniteData<PostPage> {
  const others = withoutPost(data, post.id);
  // The list holds a month and the months before it, so a later date does not belong in it
  const isInRange = month === null || post.date <= `${month}-31`;
  if (isInRange === false || isBeyondLoaded(others, post)) {
    return others;
  }

  // Where it goes among the posts is decided when the page lists them, by date and ID
  const [first, ...rest] = others.pages;
  if (first === undefined) {
    return others;
  }

  return {
    ...others,
    pages: [{ ...first, posts: [post, ...first.posts] }, ...rest],
  };
}

/** An older post than the last one that was loaded comes with a later part, from the API. */
function isBeyondLoaded(data: InfiniteData<PostPage>, post: Post) {
  const next = data.pages.at(-1)?.next;
  if (next === null || next === undefined) {
    return false;
  }

  // The cursor is the date and the ID of the last post that was loaded: `2025-02-10_` and the ID
  const separator = next.indexOf('_');
  if (separator < 0) {
    return false;
  }

  const last = {
    date: next.slice(0, separator),
    id: next.slice(separator + 1),
  };
  return compareInTimeline(post, last) > 0;
}

function withoutPost(data: InfiniteData<PostPage>, id: string) {
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      posts: page.posts.filter((post) => post.id !== id),
    })),
  };
}
