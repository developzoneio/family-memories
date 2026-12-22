import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';

import { PostCard } from './PostCard';
import { usePosts } from './use-posts';

/** Home: the posts of the whole family, newest first; older ones load near the end (FR-705). */
export function HomePage() {
  const { t } = useTranslation();
  const posts = usePosts();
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

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('posts.title')}</h1>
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
