import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type MyPhoto, renditionUrl } from '@/api/photos';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { useMyPhotos } from '@/features/photos';
import { cn } from '@/lib/utils';

type ChooseMyPhotosProps = {
  /** Photos already in the composer, which are not offered again. */
  chosenIds: ReadonlySet<string>;
  /** How many more photos the post can take. */
  room: number;
  onAdd: (photos: MyPhoto[]) => void;
  onClose: () => void;
};

/** "Chọn từ Ảnh của tôi": the person's photos that are neither posted nor failed (plan §7). */
export function ChooseMyPhotos({
  chosenIds,
  room,
  onAdd,
  onClose,
}: ChooseMyPhotosProps) {
  const { t } = useTranslation();
  const photos = useMyPhotos();
  const [selected, setSelected] = useState<MyPhoto[]>([]);
  // Named as in "Ảnh của tôi", so the person finds the same photo by the same name
  const offered = (photos.data ?? []).flatMap((photo, index) =>
    photo.postId === null &&
    photo.state !== 'Failed' &&
    chosenIds.has(photo.id) === false
      ? [{ photo, label: t('photos.photoLabel', { position: index + 1 }) }]
      : [],
  );
  const isTooMany = selected.length > room;

  function toggle(photo: MyPhoto) {
    setSelected((before) =>
      before.some(({ id }) => id === photo.id)
        ? before.filter(({ id }) => id !== photo.id)
        : [...before, photo],
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        if (isOpen === false) {
          onClose();
        }
      }}
    >
      <DialogContent closeLabel={t('composer.close')} className="max-w-2xl">
        <DialogTitle>{t('composer.chooseTitle')}</DialogTitle>
        <DialogDescription className="text-muted-foreground">
          {t('composer.chooseHint')}
        </DialogDescription>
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
        {photos.data !== undefined && offered.length === 0 && (
          <p className="text-muted-foreground">{t('composer.chooseEmpty')}</p>
        )}
        {offered.length > 0 && (
          <ul className="grid grid-cols-3 gap-2 tablet:grid-cols-4">
            {offered.map(({ photo, label }) => {
              const isSelected = selected.some(({ id }) => id === photo.id);
              return (
                <li key={photo.id} className="min-w-0">
                  <button
                    type="button"
                    aria-label={label}
                    aria-pressed={isSelected}
                    className={cn(
                      'block aspect-square w-full overflow-hidden rounded-control border-4 bg-muted outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      isSelected ? 'border-primary' : 'border-transparent',
                    )}
                    onClick={() => toggle(photo)}
                  >
                    {photo.state === 'Ready' ? (
                      <img
                        src={renditionUrl(photo.id, 'small')}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="grid h-full place-items-center p-1 text-center text-sm text-muted-foreground">
                        {t('photos.processing')}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {isTooMany && <ErrorMessage>{t('composer.tooMany')}</ErrorMessage>}
        <div className="flex justify-end">
          <Button
            type="button"
            disabled={selected.length === 0 || isTooMany}
            onClick={() => {
              onAdd(selected);
              onClose();
            }}
          >
            {t('composer.addChosen', { count: selected.length })}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
