import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { renditionUrl } from '@/api/photos';

import type { TimelinePhoto } from './timeline-rows';

// The bar and the header above the page stay on the screen, and the tab bar below it: a control that is scrolled to
// must come out clear of them
const CLEARANCE =
  'scroll-mt-32 scroll-mb-20 desktop:scroll-mt-20 desktop:scroll-mb-4';
const FOCUS =
  'outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset';

type TimelineTileProps = {
  tile: TimelinePhoto;
  onOpen: (photoId: string) => void;
};

/** One square tile: the photo, or what to say about a photo that is not ready. */
export function TimelineTile({ tile, onOpen }: TimelineTileProps) {
  const { t } = useTranslation();
  const { photo, post, position } = tile;
  const label = t('timeline.photoLabel', { position });

  if (photo.state === 'Ready') {
    return (
      <button
        type="button"
        data-photo-id={photo.id}
        aria-label={t('photos.openPhoto', { photo: label })}
        className={`block size-full ${CLEARANCE} ${FOCUS}`}
        onClick={() => onOpen(photo.id)}
      >
        <SmallPhoto src={renditionUrl(photo.id, 'small')} label={label} />
      </button>
    );
  }

  if (photo.state === 'Failed') {
    // The post is where it can be tried again or deleted, by those who may
    return (
      <Link
        to={`/posts/${encodeURIComponent(post.id)}`}
        className={`grid size-full place-items-center overflow-hidden px-1 text-center text-sm text-muted-foreground underline underline-offset-4 ${CLEARANCE} ${FOCUS}`}
      >
        {t('photos.failed')}
      </Link>
    );
  }

  return (
    <p className="grid size-full place-items-center overflow-hidden px-1 text-center text-sm text-muted-foreground">
      {t('photos.processing')}
    </p>
  );
}

function SmallPhoto({ src, label }: { src: string; label: string }) {
  const image = useCallback(
    (element: HTMLImageElement) => {
      // In development React attaches twice, and the first cleanup took the address away
      if (element.hasAttribute('src') === false) {
        element.src = src;
      }

      return () => {
        // The browser goes on loading a photo that left the page. Someone who scrolls quickly passes more of them than
        // the connection can carry, and those on the screen would wait for all of them
        if (element.complete === false) {
          element.removeAttribute('src');
        }
      };
    },
    [src],
  );

  return (
    <img
      ref={image}
      src={src}
      alt={label}
      loading="lazy"
      decoding="async"
      className="size-full object-cover"
    />
  );
}
