import { describe, expect, it } from 'vitest';

import { fakePost } from '@/test/fake-api';

import {
  columnsFor,
  findSamePlace,
  type Metrics,
  placeRows,
} from './timeline-layout';
import { groupByDay } from './timeline-rows';

const BAR = 200;

function metricsOf(width: number, columns: number): Metrics {
  return { width, columns, rem: 16, offset: BAR };
}

/** Seven photos on one day, and two in the month before. */
const groups = groupByDay(
  [
    { id: 'b', date: '2025-02-10', count: 7 },
    { id: 'a', date: '2025-01-10', count: 2 },
  ].map(({ id, date, count }) =>
    fakePost({
      id,
      date,
      photos: Array.from({ length: count }, (_, index) => ({
        id: `${id}-${index + 1}`,
        state: 'Ready' as const,
        width: 800,
        height: 600,
      })),
    }),
  ),
);

describe('columnsFor', () => {
  it.each([
    { width: 288, rem: 16, isWide: false, columns: 3 },
    { width: 328, rem: 16, isWide: false, columns: 3 },
    { width: 529, rem: 16, isWide: true, columns: 5 },
    { width: 720, rem: 16, isWide: true, columns: 5 },
    // Text at 200 %: a tile can hold text too, such as that of a failed photo
    { width: 296, rem: 32, isWide: false, columns: 2 },
    { width: 720, rem: 32, isWide: true, columns: 3 },
  ])(
    'gives $columns to a list of $width px with text of $rem px',
    ({ width, rem, isWide, columns }) => {
      expect(columnsFor({ width, rem, isWide })).toBe(columns);
    },
  );
});

describe('findSamePlace', () => {
  // Tiles of 100 px: the rows of the first day start at 56 + 44 = 100, 204 and 308
  const upright = metricsOf(308, 3);
  // Tiles of 200 px: they start at 100 and 304
  const turned = metricsOf(1016, 5);
  const before = { rows: placeRows(groups, upright), metrics: upright };
  const after = { rows: placeRows(groups, turned), metrics: turned };

  it('keeps the first photo on the screen, as far above it as before', () => {
    // Photo 4, half of which is above the screen; it is in the first row now
    expect(findSamePlace(before, after, BAR + 254)).toBe(BAR + 200);
    // And back: its row starts with photo 1
    expect(findSamePlace(after, before, BAR + 200)).toBe(BAR + 150);
  });

  it('keeps what is above the photos too', () => {
    expect(findSamePlace(before, after, BAR)).toBeNull();
    expect(findSamePlace(before, after, 0)).toBeNull();
  });

  it('gives no place behind the end', () => {
    expect(findSamePlace(before, after, 50_000)).toBeNull();
  });
});
