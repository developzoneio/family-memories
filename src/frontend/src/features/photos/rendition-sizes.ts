const SMALL_EDGE = 400;
const MEDIUM_EDGE = 1280;
const LARGE_EDGE = 2048;

export type RenditionSize = { width: number; height: number };

/**
 * The sizes of the renditions of a photo. They fit within a square and are never enlarged, as the API makes them
 * (`MagickPhotoRenderer`).
 */
export function getRenditionSizes(width: number, height: number) {
  return {
    small: fit(width, height, SMALL_EDGE),
    medium: fit(width, height, MEDIUM_EDGE),
    large: fit(width, height, LARGE_EDGE),
  };
}

function fit(width: number, height: number, edge: number): RenditionSize {
  const scale = Math.min(1, edge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
