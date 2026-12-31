import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';

import { Composer } from './Composer';
import { addPost, POSTS_KEY } from './post-cache';
import { HomeBanner } from './HomeBanner';
import type { PostRemoval } from './PostCard';
import { PostSlot } from './PostSlot';
import { TetBanner } from './TetBanner';
import { isTetSeason } from './tet-season';
import type { ComposerResult } from './use-composer';
import { useHeldPhotos } from './use-held-photos';
import { useKeptPhotos } from './use-kept-photos';
import { usePosts } from './use-posts';

/** Home: the posts of the whole family, newest first; older ones load near the end (FR-705). */
export function HomePage({ userName }: { userName: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const posts = usePosts();
  // Set by the page of a post, when the person deleted it there
  const location = useLocation();
  const isAfterDelete =
    (location.state as { deleted?: boolean } | null)?.deleted === true;
  // A new round gives an empty composer, with its own upload queue
  const [round, setRound] = useState(0);
  const [notice, setNotice] = useState<
    ComposerResult['kind'] | PostRemoval | null
  >(isAfterDelete ? 'deleted' : null);
  const heading = useRef<HTMLHeadingElement>(null);
  const mustFocusHeading = useRef(isAfterDelete);
  const end = useRef<HTMLDivElement>(null);
  const {
    data,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  } = posts;
  const loaded = data?.pages.flatMap((page) => page.posts);
  const items = loaded ?? [];
  const { isHeld, release } = useHeldPhotos(loaded);
  const keepPhoto = useKeptPhotos();
  const pageCount = data?.pages.length ?? 0;

  // Once a deleted post has left the list, together with whatever had the focus in it
  useEffect(() => {
    if (mustFocusHeading.current) {
      mustFocusHeading.current = false;
      heading.current?.focus();
    }
  }, [data]);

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

  // The same function every time, or every card would be rendered again
  const removed = useCallback((reason: PostRemoval) => {
    mustFocusHeading.current = true;
    setNotice(reason);
  }, []);

  // There is one banner at a time, and it takes in and styles the one heading of the page
  const Banner = isTetSeason(new Date()) ? TetBanner : HomeBanner;

  return (
    <div className="space-y-6">
      {/* Closer together on a phone, where "Đăng" has to be on the first screen */}
      <div className="space-y-3 tablet:space-y-6">
        <Banner>
          <h1 ref={heading} tabIndex={-1} className="outline-none">
            {t('posts.title')}
          </h1>
        </Banner>
        <Composer
          key={round}
          userName={userName}
          onFinished={finish}
          onCancel={cancel}
        />
      </div>
      {notice !== null && (
        <p role="status">
          {notice === 'deleted' || notice === 'gone'
            ? t(`posts.${notice}`)
            : t(`composer.${notice}`)}
        </p>
      )}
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
          {items.map((post, index) => (
            <PostSlot
              key={post.id}
              index={index}
              post={post}
              isFirst={index === 0}
              arePhotosHeld={isHeld && index > 0}
              onPhotosSettled={release}
              onPhotoLeft={keepPhoto}
              onRemoved={removed}
            />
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
