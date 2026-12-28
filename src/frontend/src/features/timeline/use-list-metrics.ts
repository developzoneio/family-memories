import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

import { columnsFor, type Metrics } from './timeline-layout';

// The size class of the layout: mobile up to 576 px, and the main column is at most `max-w-3xl`
const PHONE_MAX_PX = 576;
const COLUMN_MAX_PX = 768;

// Kept while the app is open, so that going back to the timeline starts with the size it had, and the list has its
// whole height when the browser restores the place (plan §7)
let remembered: Metrics | null = null;

/**
 * How wide the list is, how many tiles are in a row, and how large a rem is. They decide the height of every row. The
 * first render has the sizes of the last time, or a guess from the screen, because the list is not measured before it
 * is in the page; it is measured at once after, before anything is painted, and again whenever it changes.
 */
export function useListMetrics(list: RefObject<HTMLElement | null>) {
  const probe = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState<Metrics>(() => remembered ?? guess());

  useLayoutEffect(() => {
    const element = list.current;
    const unit = probe.current;
    if (element === null || unit === null) {
      return;
    }

    function measure() {
      const rect = element!.getBoundingClientRect();
      const width = rect.width || element!.clientWidth;
      if (width === 0) {
        return;
      }

      const rem = unit!.getBoundingClientRect().height || 16;
      const next: Metrics = {
        width,
        columns: columnsFor({ width, rem, isWide: isWide() }),
        rem,
        offset: rect.top + window.scrollY,
      };
      remembered = next;
      setMetrics((before) => (isSame(before, next) ? before : next));
    }

    measure();
    window.addEventListener('resize', measure);
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(measure);
    observer?.observe(element);
    // One rem tall, so that it changes with the size of text that the person chose
    observer?.observe(unit);
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [list]);

  return { metrics, probe };
}

function isWide() {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia(`(min-width: ${PHONE_MAX_PX + 1}px)`).matches
    : window.innerWidth > PHONE_MAX_PX;
}

function guess(): Metrics {
  const isOnWide = isWide();
  const margin = isOnWide ? 48 : 32;
  const width = Math.min(COLUMN_MAX_PX, window.innerWidth) - margin;
  const rem = 16;
  return {
    width,
    columns: columnsFor({ width, rem, isWide: isOnWide }),
    rem,
    offset: 0,
  };
}

function isSame(a: Metrics, b: Metrics) {
  return (
    a.width === b.width &&
    a.columns === b.columns &&
    a.rem === b.rem &&
    a.offset === b.offset
  );
}
