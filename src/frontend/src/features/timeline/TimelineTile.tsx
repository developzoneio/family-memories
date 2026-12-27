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
        <img
          src={renditionUrl(photo.id, 'small')}
          alt={label}
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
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
