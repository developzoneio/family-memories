import type { Row } from './timeline-rows';

// Headings are measured in rem, so that larger text gives them more room
const MONTH_REM = 3.5;
const DAY_REM = 2.75;
/** The space between tiles, in px. */
export const TILE_GAP = 4;

export type Metrics = {
  /** The width of the list, in px. */
  width: number;
  /** Tiles in a row: three on a phone, five on a wider screen. */
  columns: number;
  /** The size of text at the root, in px. */
  rem: number;
  /** How far the list starts from the top of the page, in px. */
  offset: number;
};

/** The side of a square tile, in px. */
export function tileSizeOf({ width, columns }: Metrics) {
  return (width - (columns - 1) * TILE_GAP) / columns;
}

/** The height of a row, which is known without showing it: that is why only the near ones need to be in the page. */
export function rowHeightOf(row: Row, metrics: Metrics) {
  switch (row.kind) {
    case 'month':
      return MONTH_REM * metrics.rem;
    case 'day':
      return DAY_REM * metrics.rem;
    case 'tiles':
      return tileSizeOf(metrics) + TILE_GAP;
  }
}
