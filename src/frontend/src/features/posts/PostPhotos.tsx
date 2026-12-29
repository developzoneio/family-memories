import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type Photo, renditionUrl, retryPhoto } from '@/api/photos';
import type { Post } from '@/api/posts';
import { useApiAction } from '@/api/use-api-action';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';
import {
  DeletePhotoDialog,
  getRenditionSizes,
  MY_PHOTOS_KEY,
  PhotoViewer,
  refreshMyPhotos,
  type ViewerPhoto,
} from '@/features/photos';
import { cn } from '@/lib/utils';

import { reloadPost, replacePost } from './post-cache';

const MAX_TILES = 5;
// The card is at most as wide as the main column (`max-w-3xl`)
const CARD_REM = 48;

type Tile = {
  span: string;
  aspect: string;
  /** Width by height of a tile that fills the card. */
  wideRatio?: number;
};

/** Where each tile goes, by the number of tiles: the first number is its share of a row of six. */
const LAYOUTS: Record<number, Tile[]> = {
  1: [{ span: 'col-span-6', aspect: 'aspect-4/3', wideRatio: 4 / 3 }],
  2: Array(2).fill({ span: 'col-span-3', aspect: 'aspect-square' }),
  3: [
    { span: 'col-span-6', aspect: 'aspect-video', wideRatio: 16 / 9 },
    { span: 'col-span-3', aspect: 'aspect-square' },
    { span: 'col-span-3', aspect: 'aspect-square' },
  ],
  4: Array(4).fill({ span: 'col-span-3', aspect: 'aspect-square' }),
  5: [
    { span: 'col-span-3', aspect: 'aspect-square' },
    { span: 'col-span-3', aspect: 'aspect-square' },
    ...Array(3).fill({ span: 'col-span-2', aspect: 'aspect-square' }),
  ],
};

type PostPhotosProps = {
  post: Post;
  /** The first post of the page, whose photos load before those of the others (DEC-711). */
  isFirst: boolean;
  /** Shows the tiles without their photos, which wait for those of the first post. */
  isHeld: boolean;
  /** Each photo on the card has loaded, or cannot. */
  onSettled?: () => void;
  /** Receives each photo that leaves the page. */
  onPhotoLeft?: (photoId: string, image: HTMLImageElement) => void;
  /** The last photo was deleted, and the post with it. */
  onEmptied: () => void;
};

/** Up to five photos of a post, with "+15" on the last; each opens the viewer among the photos of the post. */
export function PostPhotos({
  post,
  isFirst,
  isHeld,
  onSettled,
  onPhotoLeft,
  onEmptied,
}: PostPhotosProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { run, isRunning, error } = useApiAction();
  const [openId, setOpenId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const isReturningFocus = useRef(false);
  const settledIds = useRef(new Set<string>());

  useEffect(() => {
    if (openId === null && isReturningFocus.current) {
      isReturningFocus.current = false;
      trigger.current?.focus();
    }
  }, [openId]);

  const tiles = post.photos.slice(0, MAX_TILES);
  const rest = post.photos.length - tiles.length;
  const layout = LAYOUTS[tiles.length] ?? [];
  const labelOf = (index: number) =>
    t('posts.photoLabel', { position: index + 1 });
  const viewable: ViewerPhoto[] = post.photos.flatMap((photo, index) =>
    photo.state === 'Ready' ? [{ ...photo, label: labelOf(index) }] : [],
  );

  function settle(photoId: string) {
    settledIds.current.add(photoId);
    const isWaiting = tiles.some(
      ({ id, state }) =>
        state === 'Ready' && settledIds.current.has(id) === false,
    );
    if (isWaiting === false) {
      onSettled?.();
    }
  }

  function retry(photo: Photo) {
    void run(() => retryPhoto(photo.id), {
      onSuccess: () => {
        replacePost(queryClient, {
          ...post,
          photos: post.photos.map((each) =>
            each.id === photo.id ? { ...each, state: 'Processing' } : each,
          ),
        });
        void queryClient.invalidateQueries({ queryKey: MY_PHOTOS_KEY });
      },
    });
  }

  function forget(photoId: string) {
    setDeletingId(null);
    trigger.current = null;
    refreshMyPhotos(queryClient);

    const left = post.photos.filter(({ id }) => id !== photoId);
    if (left.length === 0) {
      onEmptied();
    } else {
      replacePost(queryClient, { ...post, photos: left });
    }
  }

  // To the photo that was asked about, or to the photos when it is gone
  function returnFocus(event: Event) {
    event.preventDefault();
    const target = trigger.current?.isConnected
      ? trigger.current
      : list.current;
    target?.focus();
  }

  return (
    <>
      <ul
        ref={list}
        tabIndex={-1}
        className="grid grid-cols-6 gap-1 overflow-hidden rounded-control outline-none"
      >
        {tiles.map((photo, index) => {
          const label = labelOf(index);
          const isLast = index === tiles.length - 1 && rest > 0;
          const { span, aspect, wideRatio } = layout[index] ?? layout[0]!;
          return (
            <li
              key={photo.id}
              // A failed photo has text and buttons, which a small tile of a fixed shape would cut off
              className={cn(
                'relative min-w-0 bg-muted',
                span,
                photo.state !== 'Failed' && aspect,
              )}
            >
              {photo.state === 'Ready' ? (
                <button
                  type="button"
                  aria-label={
                    isLast
                      ? t('posts.openPhotoWithRest', {
                          photo: label,
                          count: rest,
                        })
                      : t('photos.openPhoto', { photo: label })
                  }
                  className="block h-full w-full outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
                  onClick={(event) => {
                    trigger.current = event.currentTarget;
                    setOpenId(photo.id);
                  }}
                >
                  {isHeld === false && (
                    <PhotoImage
                      photo={photo}
                      label={label}
                      wideRatio={wideRatio}
                      loading={isFirst ? 'eager' : 'lazy'}
                      onSettled={() => settle(photo.id)}
                      onLeft={onPhotoLeft}
                    />
                  )}
                </button>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 px-1 py-2 text-center text-sm text-muted-foreground">
                  <p>
                    {photo.state === 'Processing'
                      ? t('photos.processing')
                      : t('photos.failed')}
                  </p>
                  {/* In a line of its own: over the tile, it would cover the text and the buttons */}
                  {isLast && (
                    <p className="text-lg leading-none font-bold text-foreground">
                      {t('posts.morePhotos', { count: rest })}
                    </p>
                  )}
                  {photo.state === 'Failed' && post.canEdit && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isRunning}
                      aria-label={t('posts.retryPhotoLabel', { photo: label })}
                      onClick={() => retry(photo)}
                    >
                      {t('photos.retry')}
                    </Button>
                  )}
                  {photo.state === 'Failed' && post.canDelete && (
                    <Button
                      type="button"
                      variant="outline"
                      aria-label={t('photos.deletePhotoLabel', {
                        photo: label,
                      })}
                      onClick={(event) => {
                        trigger.current = event.currentTarget;
                        setDeletingId(photo.id);
                      }}
                    >
                      {t('photos.delete')}
                    </Button>
                  )}
                </div>
              )}
              {isLast && photo.state === 'Ready' && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 grid place-items-center bg-black/50 text-3xl font-bold text-white"
                >
                  {t('posts.morePhotos', { count: rest })}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {error !== null && (
        <ErrorMessage>{t('photos.actionFailed')}</ErrorMessage>
      )}
      {openId !== null && (
        <PhotoViewer
          photos={viewable}
          index={Math.max(
            0,
            viewable.findIndex(({ id }) => id === openId),
          )}
          onClose={() => {
            isReturningFocus.current = true;
            setOpenId(null);
          }}
          // Posts hold the photos of their author only, so who may delete the post may delete its photos
          onDelete={
            post.canDelete
              ? ({ id }) => {
                  setOpenId(null);
                  setDeletingId(id);
                }
              : undefined
          }
        />
      )}
      {deletingId !== null && (
        <DeletePhotoDialog
          photoId={deletingId}
          warning={post.photos.length === 1 ? 'last' : 'posted'}
          onDeleted={() => forget(deletingId)}
          onFailure={() => void reloadPost(queryClient, post.id)}
          onClose={() => setDeletingId(null)}
          onCloseAutoFocus={returnFocus}
        />
      )}
    </>
  );
}

/** A photo that fills the card offers every rendition, and the browser chooses; smaller tiles use the small one. */
function PhotoImage({
  photo,
  label,
  wideRatio,
  loading,
  onSettled,
  onLeft,
}: {
  photo: Photo;
  label: string;
  wideRatio: number | undefined;
  loading: 'eager' | 'lazy';
  onSettled: () => void;
  onLeft: ((photoId: string, image: HTMLImageElement) => void) | undefined;
}) {
  const image = useCallback(
    (element: HTMLImageElement) => () => onLeft?.(photo.id, element),
    [onLeft, photo.id],
  );
  const className = cn(
    'h-full w-full',
    wideRatio === undefined ? 'object-cover' : 'object-contain',
  );
  if (
    wideRatio === undefined ||
    photo.width === null ||
    photo.height === null
  ) {
    return (
      <img
        ref={image}
        src={renditionUrl(photo.id, 'small')}
        alt={label}
        loading={loading}
        onLoad={onSettled}
        onError={onSettled}
        className={className}
      />
    );
  }

  const sizes = getRenditionSizes(photo.width, photo.height);
  return (
    <img
      ref={image}
      src={renditionUrl(photo.id, 'large')}
      srcSet={(['small', 'medium', 'large'] as const)
        .map((size) => `${renditionUrl(photo.id, size)} ${sizes[size].width}w`)
        .join(', ')}
      sizes={describeShownWidth(photo.width / photo.height / wideRatio)}
      width={sizes.large.width}
      height={sizes.large.height}
      alt={label}
      loading={loading}
      onLoad={onSettled}
      onError={onSettled}
      className={className}
    />
  );
}

/** The whole photo is shown, so one that is taller than its tile is narrower than the card. */
function describeShownWidth(shareOfCard: number) {
  const share = Math.min(1, shareOfCard);
  const rem = Number((CARD_REM * share).toFixed(2));
  const percent = Number((100 * share).toFixed(2));
  return `(min-width: ${CARD_REM}rem) ${rem}rem, ${percent}vw`;
}
