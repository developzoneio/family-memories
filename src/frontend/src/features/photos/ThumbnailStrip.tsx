import {
  defaultRangeExtractor,
  type Range,
  useVirtualizer,
} from '@tanstack/react-virtual';
import { useCallback, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ACTION_NEXT,
  ACTION_PREV,
  type ComponentProps,
  createModule,
  MODULE_CONTROLLER,
  type PluginProps,
  useEvents,
  useKeyboardNavigation,
  useLightboxState,
  useMotionPreference,
  useSensors,
} from 'yet-another-react-lightbox';

import { cn } from '@/lib/utils';

declare module 'yet-another-react-lightbox' {
  interface SlideImage {
    /** The small rendition, for the strip below the photo. */
    smallSrc?: string;
  }
}

// In pixels. Large text does not make the pictures larger, which would take the room of the photo
const THUMBNAIL_SIZE = 56;
const GAP = 8;
// Room for the outline of the shown photo
const PADDING = 12;

/** Puts the strip below the photo, which gets the rest of the height. */
export function ThumbnailStrip({ addParent }: PluginProps) {
  addParent(
    MODULE_CONTROLLER,
    createModule('thumbnail-strip', ViewerWithStrip),
  );
}

function ViewerWithStrip({ children }: ComponentProps) {
  const { slides } = useLightboxState();

  return (
    <div className="flex size-full flex-col">
      <div className="relative min-h-0 flex-1">{children}</div>
      {slides.length > 1 && <Strip />}
    </div>
  );
}

/**
 * All photos of the viewer in a row that scrolls by itself. Only the pictures near its visible part are in the page, so
 * a long list is not loaded at once. The Tab key stops at the shown photo only; the arrow keys move from there. On a
 * low screen, such as a phone on its side, there is no strip.
 */
function Strip() {
  const { t } = useTranslation();
  const { slides, currentIndex } = useLightboxState();
  const { publish } = useEvents();
  const { registerSensors, subscribeSensors } = useSensors();
  useKeyboardNavigation(subscribeSensors);
  const isMotionReduced = useMotionPreference();
  const scroller = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  const placed = useRef<{ index: number; width: number } | null>(null);
  // The shown photo stays in the page while the person scrolls away from it: it may have the focus
  const rangeExtractor = useCallback(
    (range: Range) =>
      [...new Set([...defaultRangeExtractor(range), currentIndex])].sort(
        (one, other) => one - other,
      ),
    [currentIndex],
  );
  // Its functions are used here only, and are not given to anything memoized
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    horizontal: true,
    count: slides.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => THUMBNAIL_SIZE,
    gap: GAP,
    paddingStart: PADDING,
    paddingEnd: PADDING,
    overscan: 2,
    rangeExtractor,
  });
  const width = virtualizer.scrollRect?.width ?? 0;

  // Brings the shown photo to the middle, also when the screen was turned
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element === null || width === 0) {
      return;
    }

    const before = placed.current;
    placed.current = { index: currentIndex, width };
    const isNextTo =
      before?.width === width && Math.abs(before.index - currentIndex) === 1;
    element.scrollTo({
      left:
        PADDING +
        currentIndex * (THUMBNAIL_SIZE + GAP) +
        THUMBNAIL_SIZE / 2 -
        width / 2,
      // Further away, it would load everything on the way
      behavior: isNextTo && isMotionReduced === false ? 'smooth' : 'instant',
    });
  }, [currentIndex, width, isMotionReduced]);

  // The focus goes along with the shown photo
  useLayoutEffect(() => {
    if (scroller.current?.contains(document.activeElement) === true) {
      current.current?.focus({ preventScroll: true });
    }
  }, [currentIndex]);

  function show(index: number) {
    if (index !== currentIndex) {
      publish(index > currentIndex ? ACTION_NEXT : ACTION_PREV, {
        count: Math.abs(index - currentIndex),
      });
    }
  }

  return (
    <nav
      aria-label={t('viewer.thumbnails')}
      className="hidden bg-viewer pb-[env(safe-area-inset-bottom)] [@media(min-height:30rem)]:block"
      {...registerSensors}
    >
      <div
        ref={scroller}
        tabIndex={-1}
        className="overflow-x-auto overscroll-contain py-[12px] outline-none [scrollbar-width:none]"
      >
        <ul
          className="relative mx-auto"
          style={{ width: virtualizer.getTotalSize(), height: THUMBNAIL_SIZE }}
        >
          {virtualizer.getVirtualItems().map(({ index, start }) => {
            const slide = slides[index];
            const isCurrent = index === currentIndex;

            return (
              <li
                key={index}
                className="absolute top-0"
                style={{ left: start }}
              >
                <button
                  ref={isCurrent ? current : undefined}
                  type="button"
                  tabIndex={isCurrent ? 0 : -1}
                  aria-current={isCurrent ? true : undefined}
                  aria-label={t('viewer.showPhoto', {
                    position: index + 1,
                    total: slides.length,
                  })}
                  className={cn(
                    'block cursor-pointer overflow-hidden rounded-lg bg-white/10 outline-offset-1 focus-visible:outline-3 focus-visible:outline-white',
                    isCurrent
                      ? 'outline-3 outline-primary-light'
                      : 'opacity-65 hover:opacity-100 focus-visible:opacity-100',
                  )}
                  style={{ width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE }}
                  onClick={() => show(index)}
                >
                  {slide !== undefined && 'smallSrc' in slide && (
                    <img
                      src={slide.smallSrc}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                      className="size-full object-cover"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
