import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  deletePhoto,
  listPhotos,
  type Photo,
  renditionUrl,
  retryPhoto,
} from '@/api/photos';
import { useApiAction } from '@/api/use-api-action';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

import { UploadPhotos } from './UploadPhotos';

const PHOTOS_KEY = ['photos', 'mine'] as const;

export function MyPhotosPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const photos = useQuery({
    queryKey: PHOTOS_KEY,
    queryFn: ({ signal }) => listPhotos(signal),
    refetchInterval: ({ state }) =>
      state.data?.some((photo) => photo.state === 'Processing') ? 3000 : false,
  });
  const { run, isRunning, error } = useApiAction();
  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const [dialog, setDialog] = useState<{
    kind: 'view' | 'delete';
    photo: Photo;
    label: string;
  } | null>(null);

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
    if (trigger.current?.isConnected) trigger.current.focus();
    else heading.current?.focus();
  }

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
        <Dialog open onOpenChange={() => setDialog(null)}>
          <DialogContent
            aria-describedby={undefined}
            closeLabel={t('photos.close')}
            onCloseAutoFocus={restoreFocus}
            className="inset-0 grid h-dvh max-h-none w-full max-w-none translate-x-0 translate-y-0 place-items-center rounded-none border-0 bg-viewer p-4 pt-14 text-white [&>button]:text-white [&>button:hover]:bg-white/15"
          >
            <DialogTitle className="sr-only">{dialog.label}</DialogTitle>
            <img
              src={renditionUrl(dialog.photo.id, 'large')}
              alt={dialog.label}
              className="max-h-[calc(100dvh-4.5rem)] max-w-full object-contain"
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
