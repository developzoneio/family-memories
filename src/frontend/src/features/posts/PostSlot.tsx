import {
  type ComponentProps,
  memo,
  startTransition,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import {
  heightOf,
  isMeasured,
  rememberSize,
  subscribeToWidth,
} from './post-heights';
import { PostCard } from './PostCard';
import { watchPlace } from './watch-place';

// Before the browser has said which posts are near
const SHOWN_AT_ONCE = 3;

type PostSlotProps = ComponentProps<typeof PostCard> & {
  /** Where the post is in the list, from 0. */
  index: number;
};

/**
 * The place of a post on Home. It is always in the list and as high as the post, but the post itself is in the page only
 * near the screen, so that hundreds of loaded posts do not make scrolling slow (DEC-712). A post that the person tapped
 * or focused stays, with its open caption, its dialog or the focus.
 */
export const PostSlot = memo(function PostSlot({
  index,
  ...card
}: PostSlotProps) {
  const { post } = card;
  const place = useRef<HTMLLIElement>(null);
  const [isNear, setIsNear] = useState(
    () =>
      typeof IntersectionObserver === 'undefined' ||
      (index < SHOWN_AT_ONCE && isMeasured(post.id) === false),
  );
  const [isTouched, setIsTouched] = useState(false);
  const isShown = isNear || isTouched;
  const height = useSyncExternalStore(subscribeToWidth, () => heightOf(post));

  useEffect(() => {
    if (place.current === null || typeof IntersectionObserver === 'undefined') {
      return;
    }

    return watchPlace(place.current, (isNowNear, isOnScreen) => {
      if (isOnScreen) {
        setIsNear(true);
      } else {
        // Not urgent, so it does not hold up scrolling
        startTransition(() => setIsNear(isNowNear));
      }
    });
  }, []);

  useEffect(() => {
    if (
      isShown === false ||
      place.current === null ||
      typeof ResizeObserver === 'undefined'
    ) {
      return;
    }

    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) {
        const { width, height } = entry.contentRect;
        rememberSize(post.id, { width, height });
      }
    });
    observer.observe(place.current);
    return () => observer.disconnect();
  }, [post.id, isShown]);

  return (
    <li
      ref={place}
      style={isShown ? undefined : { height }}
      onClickCapture={() => setIsTouched(true)}
      onFocusCapture={() => setIsTouched(true)}
    >
      {isShown && <PostCard {...card} />}
    </li>
  );
});
