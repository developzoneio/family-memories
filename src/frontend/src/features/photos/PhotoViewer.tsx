import 'yet-another-react-lightbox/styles.css';
import 'yet-another-react-lightbox/plugins/counter.css';
import './photo-viewer.css';

import { Trash2Icon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import Lightbox, {
  IconButton,
  type SlideImage,
  useLightboxState,
} from 'yet-another-react-lightbox';
import Counter from 'yet-another-react-lightbox/plugins/counter';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';

import { renditionUrl } from '@/api/photos';

import { getRenditionSizes } from './rendition-sizes';
import { ThumbnailStrip } from './ThumbnailStrip';
import type { PhotoViewerProps, ViewerPhoto } from './viewer-photo';

const PLUGINS = [Counter, Zoom, ThumbnailStrip];
const VIEWER_STATE = 'photoViewer';
// The library names its buttons by keys, which `labels` turns into the texts of the page
const DELETE_LABEL = 'Delete photo';

declare module 'yet-another-react-lightbox' {
  interface Labels {
    'Delete photo'?: string;
  }
}

/**
 * The one photo viewer of the site (DEC-709): swipe, arrow keys, zoom, "3 / 12" and a strip of all photos. It has its own entry in the
 * browser history, so the Back button of a phone closes it instead of leaving the page.
 */
export default function PhotoViewer({
  photos,
  index,
  onClose,
  onDelete,
  onOpenPost,
}: PhotoViewerProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const isOwnEntry = hasViewerState(location.state);
  const startKey = useRef(location.key);
  const hasAsked = useRef(false);
  const entryKey = useRef<string | null>(null);
  const isClosing = useRef(false);
  // What the person asked for with a button, which is done once the viewer has closed
  const then = useRef<{
    kind: 'delete' | 'post';
    photo: ViewerPhoto;
  } | null>(null);
  const leave = useRef<() => void>(onClose);
  // The library starts again at `index` whenever it is given another list. So it gets the same list as long as the
  // photos are the same, and the place of the shown photo in it when they are not
  const [shown, setShown] = useState({ photos, index });
  if (areSamePhotos(shown.photos, photos) === false) {
    setShown({ photos, index: findPlace(shown, photos) });
  }
  const slides = useMemo(() => shown.photos.map(toSlide), [shown.photos]);

  useEffect(() => {
    leave.current = () => {
      if (then.current?.kind === 'delete') {
        onDelete?.(then.current.photo);
      } else if (then.current?.kind === 'post') {
        onOpenPost?.(then.current.photo);
      } else {
        onClose();
      }
    };
  }, [onClose, onDelete, onOpenPost]);

  useEffect(() => {
    if (hasAsked.current === false) {
      hasAsked.current = true;
      void navigate(
        {
          pathname: location.pathname,
          search: location.search,
          hash: location.hash,
        },
        // The page behind the viewer stays where it is
        { state: withViewerState(location.state), preventScrollReset: true },
      );
      return;
    }

    if (entryKey.current === null) {
      if (isOwnEntry && location.key !== startKey.current) {
        entryKey.current = location.key;
      }
      return;
    }

    if (location.key !== entryKey.current) {
      // The Back button left the entry of the viewer
      entryKey.current = null;
      leave.current();
    }
  }, [isOwnEntry, navigate, location]);

  useEffect(() => {
    // A Back within milliseconds of opening: the router then shows the entry of the page again without ever having
    // shown the one of the viewer, so the effect above learns nothing
    function leaveUnseenEntry() {
      if (hasAsked.current && entryKey.current === null) {
        leave.current();
      }
    }
    window.addEventListener('popstate', leaveUnseenEntry);
    return () => window.removeEventListener('popstate', leaveUnseenEntry);
  }, []);

  function closeViewer() {
    if (isClosing.current) return;
    isClosing.current = true;
    if (entryKey.current !== null) {
      // Going back removes the entry of the viewer; the effect above then closes it
      void navigate(-1);
    } else {
      leave.current();
    }
  }

  function askToDelete(photo: ViewerPhoto) {
    then.current = { kind: 'delete', photo };
    closeViewer();
  }

  function goToPost(photo: ViewerPhoto) {
    then.current = { kind: 'post', photo };
    closeViewer();
  }

  const hasMany = shown.photos.length > 1;

  return (
    <Lightbox
      open
      close={closeViewer}
      index={shown.index}
      slides={slides}
      on={{
        view: ({ index: current }) =>
          setShown((before) =>
            before.index === current ? before : { ...before, index: current },
          ),
      }}
      plugins={PLUGINS}
      toolbar={{
        buttons: [
          onOpenPost === undefined ? null : (
            <PostButton key="post" photos={shown.photos} onClick={goToPost} />
          ),
          onDelete === undefined ? null : (
            <DeleteButton
              key="delete"
              photos={shown.photos}
              onClick={askToDelete}
            />
          ),
          'close',
        ],
      }}
      carousel={{ finite: true, preload: 1 }}
      controller={{ closeOnBackdropClick: true }}
      styles={{ container: { backgroundColor: 'var(--color-viewer)' } }}
      render={
        hasMany ? undefined : { buttonPrev: () => null, buttonNext: () => null }
      }
      labels={{
        Lightbox: t('viewer.title'),
        'Photo gallery': t('viewer.photos'),
        Carousel: t('viewer.carousel'),
        Slide: t('viewer.slide'),
        '{index} of {total}': t('viewer.position'),
        Previous: t('viewer.previous'),
        Next: t('viewer.next'),
        Close: t('viewer.close'),
        'Zoom in': t('viewer.zoomIn'),
        'Zoom out': t('viewer.zoomOut'),
        [DELETE_LABEL]: t('photos.deletePhoto'),
      }}
    />
  );
}

/** In the toolbar of the viewer, for the photo that is shown at the moment. */
function DeleteButton({
  photos,
  onClick,
}: {
  photos: ViewerPhoto[];
  onClick: (photo: ViewerPhoto) => void;
}) {
  const { currentIndex } = useLightboxState();

  return (
    <IconButton
      label={DELETE_LABEL}
      icon={Trash2Icon}
      onClick={() => {
        const photo = photos[currentIndex];
        if (photo !== undefined) {
          onClick(photo);
        }
      }}
    />
  );
}

/** In the toolbar of the viewer, as words: the way from a photo to its post. */
function PostButton({
  photos,
  onClick,
}: {
  photos: ViewerPhoto[];
  onClick: (photo: ViewerPhoto) => void;
}) {
  const { t } = useTranslation();
  const { currentIndex } = useLightboxState();

  return (
    <button
      type="button"
      className="inline-flex min-h-11 items-center rounded-control px-3 text-base font-semibold text-white outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white"
      onClick={() => {
        const photo = photos[currentIndex];
        if (photo !== undefined) {
          onClick(photo);
        }
      }}
    >
      {t('viewer.openPost')}
    </button>
  );
}

function areSamePhotos(before: ViewerPhoto[], after: ViewerPhoto[]): boolean {
  return (
    before === after ||
    (before.length === after.length &&
      before.every((photo, index) => {
        const other = after[index];
        return (
          photo.id === other?.id &&
          photo.width === other.width &&
          photo.height === other.height &&
          photo.label === other.label
        );
      }))
  );
}

/** Where the shown photo is in the new list, or the nearest place when it has gone. */
function findPlace(
  shown: { photos: ViewerPhoto[]; index: number },
  photos: ViewerPhoto[],
): number {
  const id = shown.photos[shown.index]?.id;
  const place = photos.findIndex((photo) => photo.id === id);
  return place >= 0
    ? place
    : Math.max(0, Math.min(shown.index, photos.length - 1));
}

function toSlide(photo: ViewerPhoto): SlideImage {
  const src = renditionUrl(photo.id, 'large');
  const smallSrc = renditionUrl(photo.id, 'small');
  if (photo.width === null || photo.height === null) {
    return { src, smallSrc, alt: photo.label };
  }

  const { small, large } = getRenditionSizes(photo.width, photo.height);
  return {
    src,
    smallSrc,
    alt: photo.label,
    width: large.width,
    height: large.height,
    srcSet: [
      { src: smallSrc, ...small },
      { src, ...large },
    ],
  };
}

function hasViewerState(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    VIEWER_STATE in state &&
    state[VIEWER_STATE] === true
  );
}

function withViewerState(state: unknown): Record<string, unknown> {
  const before =
    typeof state === 'object' && state !== null
      ? (state as Record<string, unknown>)
      : {};
  return { ...before, [VIEWER_STATE]: true };
}
