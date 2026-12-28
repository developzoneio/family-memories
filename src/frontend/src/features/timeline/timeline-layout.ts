import { buildRows, type DayGroup, type Row } from './timeline-rows';

// Headings are measured in rem, so that larger text gives them more room, and two lines on a screen narrow for it
const MONTH_REM = 3.5;
const MONTH_REM_NARROW = 4.5;
const DAY_REM = 2.75;
const DAY_REM_NARROW = 4;
const NARROW_REMS = 15;
const MIDDLE_REMS = 30;
const PHONE_COLUMNS = 3;
const WIDE_COLUMNS = 5;
/** The space between tiles, in px. */
export const TILE_GAP = 4;

export type Metrics = {
  /** The width of the list, in px. */
  width: number;
  /** Tiles in a row, from `columnsFor`. */
  columns: number;
  /** The size of text at the root, in px. */
  rem: number;
  /** How far the list starts from the top of the page, in px. */
  offset: number;
};

/** A row with its height, in px. */
export type PlacedRow = { row: Row; height: number };

/**
 * Tiles in a row: three on a phone, five on a wider screen. Large text gets fewer and larger tiles, because a photo that
 * is not ready has text in its tile.
 */
export function columnsFor({
  width,
  rem,
  isWide,
}: {
  width: number;
  rem: number;
  isWide: boolean;
}) {
  const rems = width / rem;
  if (rems < NARROW_REMS) {
    return 2;
  }

  return isWide && rems >= MIDDLE_REMS ? WIDE_COLUMNS : PHONE_COLUMNS;
}

/** The side of a square tile, in px. */
export function tileSizeOf({ width, columns }: Metrics) {
  return (width - (columns - 1) * TILE_GAP) / columns;
}

/** The height of a row, which is known without showing it: that is why only the near ones need to be in the page. */
function rowHeightOf(row: Row, metrics: Metrics) {
  const isNarrow = metrics.width / metrics.rem < NARROW_REMS;
  switch (row.kind) {
    case 'month':
      return (isNarrow ? MONTH_REM_NARROW : MONTH_REM) * metrics.rem;
    case 'day':
      return (isNarrow ? DAY_REM_NARROW : DAY_REM) * metrics.rem;
    case 'tiles':
      return tileSizeOf(metrics) + TILE_GAP;
  }
}

/** All rows of the list with their heights. */
export function placeRows(groups: DayGroup[], metrics: Metrics): PlacedRow[] {
  return buildRows(groups, metrics.columns).map((row) => ({
    row,
    height: rowHeightOf(row, metrics),
  }));
}

export type Layout = { rows: PlacedRow[]; metrics: Metrics };

/**
 * Where the page has to be, in px, so that the first photo on the screen stays there when the rows get another shape,
 * such as when a phone is turned. Nothing when the screen is above the list or behind its end.
 */
export function findSamePlace(
  before: Layout,
  after: Layout,
  scrollY: number,
): number | null {
  const offset = scrollY - before.metrics.offset;
  if (offset <= 0) {
    return null;
  }

  let start = 0;
  let photoId: string | undefined;
  for (const { row, height } of before.rows) {
    if (row.kind === 'tiles' && start + height > offset) {
      photoId = row.tiles[0]?.photo.id;
      break;
    }

    start += height;
  }

  let newStart = 0;
  for (const { row, height } of after.rows) {
    if (
      row.kind === 'tiles' &&
      row.tiles.some(({ photo }) => photo.id === photoId)
    ) {
      // As much of the photo is above the screen as before, in proportion to its size
      const scale = tileSizeOf(after.metrics) / tileSizeOf(before.metrics);
      return after.metrics.offset + newStart + (offset - start) * scale;
    }

    newStart += height;
  }

  return null;
}
