import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';
import { PhotoViewer, type ViewerPhoto } from '@/features/photos';

import { describeMonthInSentence } from './format-timeline';
import { arrangePosts, groupByDay } from './timeline-rows';
import { TimelineRows } from './TimelineRows';
import { useTimeline } from './use-timeline';

type TimelineListProps = {
  /** The month the list starts at, or nothing for the newest photos. */
  month: string | null;
  /** Whether the whole timeline has no photo, for the page to leave out what has nothing to act on. */
  onEmptyChange: (isEmpty: boolean) => void;
};

type Opened = { date: string; photoId: string; rowKey: string };

/** The photos from a month back, or the newest: loading, errors, more parts, and the viewer over a day. */
export function TimelineList({ month, onEmptyChange }: TimelineListProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const timeline = useTimeline(month);
  const {
    data,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  } = timeline;
  const [opened, setOpened] = useState<Opened | null>(null);
  // The row of the photo that was opened stays in the page until the focus has gone back to it
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const returnTo = useRef<string | null>(null);
  const pageCount = data?.pages.length ?? 0;

  const posts = useMemo(
    () => arrangePosts(data?.pages.flatMap((page) => page.posts) ?? []),
    [data],
  );
  const groups = useMemo(() => groupByDay(posts), [posts]);
  const isEmpty = data !== undefined && groups.length === 0;

  useEffect(() => {
    onEmptyChange(isEmpty && month === null);
    return () => onEmptyChange(false);
  }, [isEmpty, month, onEmptyChange]);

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

  // The viewer moves through the ready photos of the day that was opened, and not into another day (plan §7)
  const day = groups.find(({ date }) => date === opened?.date);
  const viewable = useMemo<ViewerPhoto[]>(
    () =>
      (day?.photos ?? []).flatMap(({ photo, position }) =>
        photo.state === 'Ready'
          ? [{ ...photo, label: t('timeline.photoLabel', { position }) }]
          : [],
      ),
    [day, t],
  );
  const openedIndex = viewable.findIndex(({ id }) => id === opened?.photoId);

  // A day that has gone, such as with its post being deleted, leaves nothing to show
  if (opened !== null && viewable.length === 0) {
    setOpened(null);
    setPinnedKey(null);
  }

  // Back to the photo that was opened, or to the list when it is gone
  useEffect(() => {
    if (opened !== null || returnTo.current === null) {
      return;
    }

    const photoId = returnTo.current;
    returnTo.current = null;
    const tiles =
      list.current?.querySelectorAll<HTMLElement>('[data-photo-id]');
    const tile = [...(tiles ?? [])].find(
      (each) => each.dataset.photoId === photoId,
    );
    (tile ?? list.current)?.focus();
    setPinnedKey(null);
  }, [opened]);

  const open = useCallback((date: string, photoId: string, rowKey: string) => {
    setPinnedKey(rowKey);
    setOpened({ date, photoId, rowKey });
  }, []);

  function close() {
    returnTo.current = opened?.photoId ?? null;
    setOpened(null);
  }

  function showPost(photo: ViewerPhoto) {
    const post = day?.photos.find((each) => each.photo.id === photo.id)?.post;
    setOpened(null);
    setPinnedKey(null);
    if (post !== undefined) {
      void navigate(`/posts/${encodeURIComponent(post.id)}`);
    }
  }

  if (timeline.isPending) {
    return <p role="status">{t('timeline.loading')}</p>;
  }

  if (timeline.isError && data === undefined) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <ErrorMessage>{t('timeline.loadFailed')}</ErrorMessage>
        <Button
          type="button"
          variant="outline"
          onClick={() => void timeline.refetch()}
        >
          {t('timeline.retry')}
        </Button>
      </div>
    );
  }

  if (isEmpty) {
    return (
      <p className="text-muted-foreground">
        {month === null
          ? t('timeline.empty')
          : t('timeline.emptyFromMonth', {
              month: describeMonthInSentence(t, month),
            })}
      </p>
    );
  }

  return (
    <>
      <TimelineRows
        groups={groups}
        listRef={list}
        pinnedKey={pinnedKey}
        onOpen={open}
      />
      {hasNextPage && (
        <div ref={end} className="flex flex-col items-center gap-3 pt-4">
          {isFetchNextPageError && (
            <ErrorMessage>{t('timeline.loadFailed')}</ErrorMessage>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage({ cancelRefetch: false })}
          >
            {isFetchingNextPage
              ? t('timeline.loadingMore')
              : t('timeline.loadMore')}
          </Button>
        </div>
      )}
      {opened !== null && viewable.length > 0 && (
        <PhotoViewer
          photos={viewable}
          index={Math.max(0, openedIndex)}
          onClose={close}
          onOpenPost={showPost}
        />
      )}
    </>
  );
}
