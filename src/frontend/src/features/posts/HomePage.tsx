import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';

import { Composer } from './Composer';
import { addPost, POSTS_KEY } from './post-cache';
import { PostCard } from './PostCard';
import type { ComposerResult } from './use-composer';
import { usePosts } from './use-posts';

/** Home: the posts of the whole family, newest first; older ones load near the end (FR-705). */
export function HomePage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const posts = usePosts();
  // A new round gives an empty composer, with its own upload queue
  const [round, setRound] = useState(0);
  const [notice, setNotice] = useState<ComposerResult['kind'] | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const {
    data,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  } = posts;
  const items = data?.pages.flatMap((page) => page.posts) ?? [];
  const pageCount = data?.pages.length ?? 0;

  // Loads the next part when the end comes near; after an error, only the button does
  useEffect(() => {
    const element = end.current;
    if (
      element === null ||
      hasNextPage === false ||
      isFetchNextPageError ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void fetchNextPage({ cancelRefetch: false });
        }
      },
      { rootMargin: '0px 0px 100% 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchNextPageError, fetchNextPage, pageCount]);

  function finish(result: ComposerResult) {
    if (result.kind === 'posted') {
      addPost(queryClient, result.post);
    } else {
      // The post exists, but this page has not seen it
      void queryClient.invalidateQueries({ queryKey: POSTS_KEY });
    }
    setNotice(result.kind);
    setRound((before) => before + 1);
  }

  function cancel() {
    setNotice(null);
    setRound((before) => before + 1);
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('posts.title')}</h1>
      <Composer key={round} onFinished={finish} onCancel={cancel} />
      {notice !== null && <p role="status">{t(`composer.${notice}`)}</p>}
      {posts.isPending && <p role="status">{t('posts.loading')}</p>}
      {posts.isError && data === undefined && (
        <div className="flex flex-wrap items-center gap-3">
          <ErrorMessage>{t('posts.loadFailed')}</ErrorMessage>
          <Button
            type="button"
            variant="outline"
            onClick={() => void posts.refetch()}
          >
            {t('posts.retry')}
          </Button>
        </div>
      )}
      {data !== undefined && items.length === 0 && (
        <p className="text-muted-foreground">{t('posts.empty')}</p>
      )}
      {items.length > 0 && (
        <ul className="space-y-4">
          {items.map((post) => (
            <li key={post.id}>
              <PostCard post={post} />
            </li>
          ))}
        </ul>
      )}
      {hasNextPage && (
        <div ref={end} className="flex flex-col items-center gap-3">
          {isFetchNextPageError && (
            <ErrorMessage>{t('posts.loadFailed')}</ErrorMessage>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage({ cancelRefetch: false })}
          >
            {isFetchingNextPage ? t('posts.loadingMore') : t('posts.loadMore')}
          </Button>
        </div>
      )}
    </div>
  );
}
