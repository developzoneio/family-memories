import type { Post } from '@/api/posts';

type Size = { width: number; height: number };

// The sizes of the card (PostCard.tsx), in px
const FRAME = 34;
const HEADER = 44;
/** The header when the time is below the name, because both do not fit on one line. */
const TALL_HEADER = 68;
const AVATAR = 48;
const MENU = 52;
/** "Hôm nay lúc 20:14", with the gap before it. */
const TIME = 142;
const GAP = 12;
/** The buttons for reactions and comments. */
const ACTIVITY = 44;
const LINE = 24;
const MAX_LINES = 6;
const LETTER = 8;
/** The rows of tiles, as in LAYOUTS (PostPhotos.tsx): tiles next to each other, and width by height of each. */
const ROWS: Record<number, [tiles: number, ratio: number][]> = {
  1: [[1, 4 / 3]],
  2: [[2, 1]],
  3: [
    [1, 16 / 9],
    [2, 1],
  ],
  4: [
    [2, 1],
    [2, 1],
  ],
  5: [
    [2, 1],
    [3, 1],
  ],
};
const MAX_TILES = 5;
const TILE_GAP = 4;

// Kept while the app is open, so that going back from a post finds the list as high as it was
const measured = new Map<string, Size>();
const listeners = new Set<() => void>();
let width = 328;

/** Remembers how large a post is on the page. */
export function rememberSize(id: string, size: Size) {
  measured.set(id, size);
  if (size.width !== width) {
    width = size.width;
    for (const listener of [...listeners]) {
      listener();
    }
  }
}

/** Tells when the posts get another width, which changes the height of all of them. */
export function subscribeToWidth(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isMeasured(id: string) {
  return measured.has(id);
}

/** The height of a post that is not in the page: as it was at this width, or else an estimate. */
export function heightOf(post: Post) {
  const size = measured.get(post.id);
  return size?.width === width ? size.height : estimateHeight(post);
}

function estimateHeight(post: Post) {
  const { caption, photos, reactions } = post;
  const inside = width - FRAME;
  const hasReactions = Object.values(reactions).some((count) => count > 0);
  const rows = ROWS[Math.min(photos.length, MAX_TILES)] ?? [];
  const tiles = rows.map(
    ([count, ratio]) => (inside - (count - 1) * TILE_GAP) / count / ratio,
  );
  const photosHeight =
    tiles.reduce((sum, height) => sum + height, 0) +
    Math.max(0, rows.length - 1) * TILE_GAP;
  return Math.round(
    FRAME +
      estimateHeader(post, inside) +
      GAP +
      estimateCaption(caption, inside) +
      photosHeight +
      GAP +
      ACTIVITY +
      // The numbers of the reactions have a line of their own
      (hasReactions ? GAP + ACTIVITY : 0),
  );
}

function estimateHeader({ author, canEdit, canDelete }: Post, inside: number) {
  const room = inside - AVATAR - (canEdit || canDelete ? MENU : 0);
  return author.length * LETTER + TIME > room ? TALL_HEADER : HEADER;
}

function estimateCaption(caption: string | null, inside: number) {
  if (caption === null) {
    return 0;
  }

  const perLine = Math.max(1, Math.floor(inside / LETTER));
  const lines = caption
    .split('\n')
    .reduce(
      (sum, line) => sum + Math.max(1, Math.ceil(line.length / perLine)),
      0,
    );
  // A longer one is cut, with a button below it
  return lines > MAX_LINES
    ? MAX_LINES * LINE + HEADER + 2 * GAP
    : lines * LINE + GAP;
}
