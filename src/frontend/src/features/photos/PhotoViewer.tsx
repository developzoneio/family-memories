import 'yet-another-react-lightbox/styles.css';
import 'yet-another-react-lightbox/plugins/counter.css';

import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import Lightbox, { type SlideImage } from 'yet-another-react-lightbox';
import Counter from 'yet-another-react-lightbox/plugins/counter';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';

import { renditionUrl } from '@/api/photos';

import { getRenditionSizes } from './rendition-sizes';
import type { PhotoViewerProps, ViewerPhoto } from './viewer-photo';

const PLUGINS = [Counter, Zoom];
const VIEWER_STATE = 'photoViewer';

/**
 * The one photo viewer of the site (DEC-709): swipe, arrow keys, zoom and "3 / 12". It has its own entry in the
 * browser history, so the Back button of a phone closes it instead of leaving the page.
 */
export default function PhotoViewer({
  photos,
  index,
  onClose,
}: PhotoViewerProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const isOwnEntry = hasViewerState(location.state);
  const startKey = useRef(location.key);
  const hasAsked = useRef(false);
  const entryKey = useRef<string | null>(null);
  const isClosing = useRef(false);
  const close = useRef(onClose);

  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (hasAsked.current === false) {
      hasAsked.current = true;
      void navigate(
        {
          pathname: location.pathname,
          search: location.search,
          hash: location.hash,
        },
        { state: withViewerState(location.state) },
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
      close.current();
    }
  }, [isOwnEntry, navigate, location]);

  function closeViewer() {
    if (isClosing.current) return;
    isClosing.current = true;
    if (entryKey.current !== null) {
      // Going back removes the entry of the viewer; the effect above then closes it
      void navigate(-1);
    } else {
      close.current();
    }
  }

  const hasMany = photos.length > 1;

  return (
    <Lightbox
      open
      close={closeViewer}
      index={index}
      slides={photos.map(toSlide)}
      plugins={PLUGINS}
      carousel={{ finite: true, preload: 1 }}
      controller={{ closeOnBackdropClick: true }}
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
      }}
    />
  );
}

function toSlide(photo: ViewerPhoto): SlideImage {
  const src = renditionUrl(photo.id, 'large');
  if (photo.width === null || photo.height === null) {
    return { src, alt: photo.label };
  }

  const { small, large } = getRenditionSizes(photo.width, photo.height);
  return {
    src,
    alt: photo.label,
    width: large.width,
    height: large.height,
    srcSet: [
      { src: renditionUrl(photo.id, 'small'), ...small },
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
