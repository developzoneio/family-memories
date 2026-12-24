import { useCallback, useEffect, useState } from 'react';

import type { Post } from '@/api/posts';

const MAX_WAIT_MS = 3000;

/**
 * Whether the photos of all posts but the first must still wait, so that the first ones have the connection for
 * themselves (DEC-711). They wait once, when Home is opened: until `release` is called, or for 3 seconds at most.
 */
export function useHeldPhotos(posts: Post[] | undefined) {
  // Posts that are here already come with their photos, from the browser's cache
  const [isHeld, setIsHeld] = useState(() => posts === undefined);
  const release = useCallback(() => setIsHeld(false), []);
  const isLoaded = posts !== undefined;
  const hasFirstPhotos =
    posts?.[0]?.photos.some(({ state }) => state === 'Ready') === true;

  useEffect(() => {
    if (isHeld === false || isLoaded === false) {
      return;
    }

    const timer = setTimeout(release, hasFirstPhotos ? MAX_WAIT_MS : 0);
    return () => clearTimeout(timer);
  }, [isHeld, isLoaded, hasFirstPhotos, release]);

  return { isHeld, release };
}
