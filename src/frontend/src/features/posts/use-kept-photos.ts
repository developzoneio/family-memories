import { useCallback, useRef } from 'react';

/**
 * Keeps the photos of posts that left the page in memory until Home is left, one for each photo (DEC-712). Without it,
 * the browser throws away hundreds of them at once, and the page stands still for about 200 ms meanwhile.
 */
export function useKeptPhotos() {
  const photos = useRef(new Map<string, HTMLImageElement>());
  return useCallback((photoId: string, image: HTMLImageElement) => {
    photos.current.set(photoId, image);
  }, []);
}
