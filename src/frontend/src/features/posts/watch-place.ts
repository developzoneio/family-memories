// Two screens above and below: enough to be ready before it is seen, also on a slow phone
const MARGIN = '200% 0px';

type OnMove = (isNear: boolean, isOnScreen: boolean) => void;

const watched = new Map<Element, OnMove>();
let observer: IntersectionObserver | null = null;

/** Tells when an element comes near the screen or leaves it. All elements share one observer. */
export function watchPlace(element: Element, onMove: OnMove) {
  observer ??= new IntersectionObserver(tell, { rootMargin: MARGIN });
  watched.set(element, onMove);
  observer.observe(element);
  return () => {
    watched.delete(element);
    observer?.unobserve(element);
    if (watched.size === 0) {
      observer?.disconnect();
      observer = null;
    }
  };
}

function tell(entries: IntersectionObserverEntry[]) {
  for (const { target, isIntersecting, boundingClientRect } of entries) {
    const { top, bottom } = boundingClientRect;
    watched.get(target)?.(
      isIntersecting,
      isIntersecting && bottom > 0 && top < window.innerHeight,
    );
  }
}
