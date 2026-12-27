import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import type { Post } from '@/api/posts';
import { useLivePost } from '@/features/posts';

import { describeDay, describeMonth } from './format-timeline';
import type { Row } from './timeline-rows';
import { TimelineTile } from './TimelineTile';

type TimelineRowProps = {
  row: Row;
  /** From the top of the list, in px. */
  top: number;
  height: number;
  /** The side of a square tile, in px. */
  tile: number;
  columns: number;
  /** Must stay the same function, or every row is rendered again. */
  onOpen: (date: string, photoId: string, rowKey: string) => void;
};

/** One row of the list: a month, a day, or some tiles. Its place and height are given, not measured. */
export const TimelineRow = memo(function TimelineRow({
  row,
  top,
  height,
  tile,
  columns,
  onOpen,
}: TimelineRowProps) {
  const { t } = useTranslation();

  return (
    <div
      data-row-key={row.key}
      className="absolute top-0 left-0 w-full"
      style={{ height, transform: `translateY(${top}px)` }}
    >
      {row.kind === 'month' && (
        <h2 className="flex h-full items-end pb-1 text-xl font-bold">
          {describeMonth(t, row.month)}
        </h2>
      )}
      {row.kind === 'day' && (
        <h3 className="flex h-full items-end pb-1 text-lg font-semibold">
          {describeDay(t, row.date)}
        </h3>
      )}
      {row.kind === 'tiles' && (
        <>
          <ul
            aria-label={t('timeline.dayPhotos', {
              day: describeDay(t, row.date),
            })}
            className="grid gap-1"
            style={{
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              height: tile,
            }}
          >
            {row.tiles.map((each) => (
              <li
                key={each.photo.id}
                aria-posinset={each.position}
                aria-setsize={row.total}
                className="min-w-0 overflow-hidden rounded-control bg-muted"
              >
                <TimelineTile
                  tile={each}
                  onOpen={(photoId) => onOpen(row.date, photoId, row.key)}
                />
              </li>
            ))}
          </ul>
          {busyPosts(row).map((post) => (
            <LivePost key={post.id} post={post} />
          ))}
        </>
      )}
    </div>
  );
});

/** The posts of this row with a photo that is being processed, each once. */
function busyPosts(row: Extract<Row, { kind: 'tiles' }>) {
  const posts = new Map<string, Post>();
  for (const { photo, post } of row.tiles) {
    if (photo.state === 'Processing') {
      posts.set(post.id, post);
    }
  }

  return [...posts.values()];
}

/** While the row is in the page, its post is asked for again every 3 seconds, and not the whole list (plan §7). */
function LivePost({ post }: { post: Post }) {
  useLivePost(post);
  return null;
}
