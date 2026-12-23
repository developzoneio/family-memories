import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import { getPost, isPostGone, type Post, type PostPage } from '@/api/posts';

/** The posts of Home, part after part. */
export const POSTS_KEY = ['posts', 'list'] as const;

export function postKey(id: string) {
  return ['posts', 'one', id] as const;
}

/** Puts a newer copy of a post wherever the page shows it, without loading the list again. */
export function replacePost(queryClient: QueryClient, fresh: Post) {
  queryClient.setQueryData<InfiniteData<PostPage>>(POSTS_KEY, (before) =>
    mapPages(before, (posts) =>
      posts.map((post) => (post.id === fresh.id ? fresh : post)),
    ),
  );
  queryClient.setQueryData<Post>(postKey(fresh.id), (before) =>
    before === undefined ? undefined : fresh,
  );
}

/** Puts the person's own new post at the top of the loaded list at once (plan §7). */
export function addPost(queryClient: QueryClient, made: Post) {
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
  void queryClient.invalidateQueries({ queryKey: postKey(id) });
}

/** Loads a post again after the API refused a change to it, so that the page shows what is true now. */
export async function reloadPost(queryClient: QueryClient, id: string) {
  try {
    replacePost(queryClient, await getPost(id, new AbortController().signal));
  } catch (error) {
    // Without an answer, the page keeps what it has; the dialog that asked has already said so
    if (isPostGone(error)) {
      removePost(queryClient, id);
    }
  }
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
