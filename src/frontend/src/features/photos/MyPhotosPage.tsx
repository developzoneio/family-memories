import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  deletePhoto,
  type Photo,
  renditionUrl,
  retryPhoto,
} from '@/api/photos';
import { useApiAction } from '@/api/use-api-action';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';

import { PhotoViewer } from './LazyPhotoViewer';
import { UploadPhotos } from './UploadPhotos';
import { MY_PHOTOS_KEY as PHOTOS_KEY, useMyPhotos } from './use-my-photos';
import type { ViewerPhoto } from './viewer-photo';

export function MyPhotosPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const photos = useMyPhotos();
  const { run, isRunning, error } = useApiAction();
  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const [dialog, setDialog] = useState<{
    kind: 'view' | 'delete';
    photo: Photo;
    label: string;
  } | null>(null);
  const isReturningFocus = useRef(false);

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: PHOTOS_KEY });
    void queryClient.invalidateQueries({ queryKey: ['photos', 'storage'] });
  }

  function ask(
    kind: 'view' | 'delete',
    photo: Photo,
    label: string,
    element: HTMLElement,
  ) {
    trigger.current = element;
    setDialog({ kind, photo, label });
  }

  function restoreFocus(event: Event) {
    event.preventDefault();
    focusTrigger();
  }

  function focusTrigger() {
    if (trigger.current?.isConnected) trigger.current.focus();
    else heading.current?.focus();
  }

  useEffect(() => {
    if (dialog === null && isReturningFocus.current) {
      isReturningFocus.current = false;
      focusTrigger();
    }
  }, [dialog]);

  function closeViewer() {
    isReturningFocus.current = true;
    setDialog(null);
  }

  // The viewer moves among the photos that can be shown, keeping the names they have in the list
  const viewable: ViewerPhoto[] = (photos.data ?? []).flatMap((photo, index) =>
    photo.state === 'Ready'
      ? [{ ...photo, label: t('photos.photoLabel', { position: index + 1 }) }]
      : [],
  );

  return (
    <div className="space-y-6">
      <h1
        ref={heading}
        tabIndex={-1}
        className="text-2xl font-bold outline-none"
      >
        {t('photos.title')}
      </h1>
      <UploadPhotos onSent={refresh} />
      {photos.isPending && <p role="status">{t('photos.loading')}</p>}
      {photos.isError && (
        <div className="flex flex-wrap items-center gap-3">
          <ErrorMessage>{t('photos.loadFailed')}</ErrorMessage>
          <Button
            type="button"
            variant="outline"
            onClick={() => void photos.refetch()}
          >
            {t('photos.retry')}
          </Button>
        </div>
      )}
      {error !== null && (
        <ErrorMessage>{t('photos.actionFailed')}</ErrorMessage>
      )}
      {photos.data?.length === 0 && (
        <p className="text-muted-foreground">{t('photos.empty')}</p>
      )}
      {photos.data && photos.data.length > 0 && (
        <ul
          aria-label={t('photos.title')}
          className="grid gap-4 tablet:grid-cols-2 desktop:grid-cols-3"
        >
          {photos.data.map((photo, index) => {
            const label = t('photos.photoLabel', { position: index + 1 });
            return (
              <li
                key={photo.id}
                aria-label={label}
                className="min-w-0 overflow-hidden rounded-card border bg-card"
              >
                {photo.state === 'Ready' ? (
                  <button
                    type="button"
                    aria-label={t('photos.openPhoto', { photo: label })}
                    className="block aspect-4/3 w-full bg-muted outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
                    onClick={(event) =>
                      ask('view', photo, label, event.currentTarget)
                    }
                  >
                    <img
                      src={renditionUrl(photo.id, 'small')}
                      alt={label}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ) : (
                  <p className="grid aspect-4/3 place-items-center bg-muted p-4 text-center text-muted-foreground">
                    {photo.state === 'Processing'
                      ? t('photos.processing')
                      : t('photos.failed')}
                  </p>
                )}
                <div className="flex flex-wrap justify-end gap-2 p-3">
                  {photo.state === 'Failed' && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isRunning}
                      onClick={() =>
                        void run(() => retryPhoto(photo.id), {
                          onSuccess: refresh,
                          onFailure: refresh,
                        })
                      }
                    >
                      {t('photos.retry')}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={(event) =>
                      ask('delete', photo, label, event.currentTarget)
                    }
                  >
                    {t('photos.delete')}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          question={t('photos.deleteTitle')}
          warning={t('photos.deleteWarning')}
          confirmLabel={t('photos.delete')}
          action={() => deletePhoto(dialog.photo.id)}
          onDone={() => {
            const id = dialog.photo.id;
            queryClient.setQueryData<Photo[]>(PHOTOS_KEY, (before) =>
              before?.filter((photo) => photo.id !== id),
            );
            trigger.current = heading.current;
            setDialog(null);
            refresh();
          }}
          onFailure={refresh}
          errorMessage={t('photos.actionFailed')}
          onClose={() => setDialog(null)}
          onCloseAutoFocus={restoreFocus}
        />
      )}
      {dialog?.kind === 'view' && (
        <PhotoViewer
          photos={viewable}
          index={Math.max(
            0,
            viewable.findIndex(({ id }) => id === dialog.photo.id),
          )}
          onClose={closeViewer}
        />
      )}
    </div>
  );
}
