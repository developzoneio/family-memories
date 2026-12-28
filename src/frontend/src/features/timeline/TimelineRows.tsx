import {
  defaultRangeExtractor,
  type Range,
  useWindowVirtualizer,
} from '@tanstack/react-virtual';
import {
  type FocusEvent,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import {
  findSamePlace,
  type Layout,
  placeRows,
  tileSizeOf,
} from './timeline-layout';
import type { DayGroup } from './timeline-rows';
import { TimelineRow } from './TimelineRow';
import { useListMetrics } from './use-list-metrics';

// About a screen and a bit more above and below; rows are 2.75 to 9 rem high
const OVERSCAN_ROWS = 10;

type TimelineRowsProps = {
  groups: DayGroup[];
  /** The element of the list, for the viewer to find the photo that it returns the focus to. */
  listRef: RefObject<HTMLDivElement | null>;
  /** A row that stays in the page, such as the one with the photo that the viewer was opened from. */
  pinnedKey: string | null;
  onOpen: (date: string, photoId: string, rowKey: string) => void;
};

/**
 * The photos by month and day. Only the rows near the screen are in the page (TanStack Virtual, DEC-709). Every row has
 * a height that is worked out from the width of the list and the size of text, so the whole list is as high as it will
 * be from the first render on, which is what lets the browser return to the place of the person (plan §7).
 */
export function TimelineRows({
  groups,
  listRef,
  pinnedKey,
  onOpen,
}: TimelineRowsProps) {
  const { t } = useTranslation();
  const { metrics, probe } = useListMetrics(listRef);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  // The height goes with the row, so that the virtualizer is told when either changes
  const rows = useMemo(() => placeRows(groups, metrics), [groups, metrics]);
  const tile = tileSizeOf(metrics);

  // The row that has the focus, or that the viewer came from, must stay: the focus would be lost with it
  const kept = useMemo(() => {
    const indexes = [focusedKey, pinnedKey].map((key) =>
      key === null ? -1 : rows.findIndex(({ row }) => row.key === key),
    );
    return indexes.filter((index) => index >= 0);
  }, [rows, focusedKey, pinnedKey]);
  const rangeExtractor = useCallback(
    (range: Range) =>
      [...new Set([...defaultRangeExtractor(range), ...kept])].sort(
        (a, b) => a - b,
      ),
    [kept],
  );

  const estimateSize = useCallback(
    (index: number) => rows[index]?.height ?? 0,
    [rows],
  );
  // A new function whenever the rows or their heights change, which is what makes the virtualizer measure them again
  const getItemKey = useCallback(
    (index: number) => rows[index]?.row.key ?? index,
    [rows],
  );
  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize,
    getItemKey,
    overscan: OVERSCAN_ROWS,
    scrollMargin: metrics.offset,
    rangeExtractor,
    // The first render already has the rows of the first screen
    initialRect: { width: window.innerWidth, height: window.innerHeight },
  });

  // Another width or size of text gives rows of another shape, and the person stays at the photo they were at
  const shown = useRef<Layout | null>(null);
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { rows, metrics };
    if (
      before === null ||
      (before.metrics.width === metrics.width &&
        before.metrics.rem === metrics.rem)
    ) {
      return;
    }

    const place = findSamePlace(before, { rows, metrics }, window.scrollY);
    if (place !== null) {
      window.scrollTo(0, place);
    }
  }, [rows, metrics]);

  function rememberFocus(event: FocusEvent) {
    const target = event.target as HTMLElement;
    setFocusedKey(
      target.closest<HTMLElement>('[data-row-key]')?.dataset.rowKey ?? null,
    );
  }

  function forgetFocus(event: FocusEvent) {
    const next = event.relatedTarget;
    if (
      next instanceof Node === false ||
      event.currentTarget.contains(next) === false
    ) {
      setFocusedKey(null);
    }
  }

  return (
    <div
      ref={listRef}
      role="region"
      tabIndex={-1}
      aria-label={t('timeline.photosByDay')}
      className="relative outline-none"
      style={{ height: virtualizer.getTotalSize() }}
      onFocusCapture={rememberFocus}
      onBlurCapture={forgetFocus}
    >
      {/* One rem high, to know when the person changes the size of text */}
      <div
        ref={probe}
        aria-hidden="true"
        className="pointer-events-none invisible absolute top-0 left-0 h-4 w-px"
      />
      {virtualizer.getVirtualItems().map((item) => {
        const placed = rows[item.index];
        return placed === undefined ? null : (
          <TimelineRow
            key={item.key}
            row={placed.row}
            top={item.start - metrics.offset}
            height={placed.height}
            tile={tile}
            columns={metrics.columns}
            onOpen={onOpen}
          />
        );
      })}
    </div>
  );
}
