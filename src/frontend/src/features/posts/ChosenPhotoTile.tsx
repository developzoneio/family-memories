import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { renditionUrl } from '@/api/photos';

import type { ChosenPhoto } from './use-composer';

/** The preview of a chosen photo. A browser that cannot show HEIC shows the name of the file (plan §7). */
export function ChosenPhotoTile({ photo }: { photo: ChosenPhoto }) {
  const { t } = useTranslation();
  const [isBroken, setIsBroken] = useState(false);
  const box =
    'grid aspect-square w-full place-items-center overflow-hidden rounded-control bg-muted';

  if (photo.kind === 'mine') {
    return photo.photo.state === 'Ready' ? (
      <img
        src={renditionUrl(photo.photo.id, 'small')}
        alt=""
        className={`${box} object-cover`}
      />
    ) : (
      <span className={`${box} p-2 text-center text-sm text-muted-foreground`}>
        {t('photos.processing')}
      </span>
    );
  }

  if (photo.previewUrl === null || isBroken) {
    return (
      <span
        className={`${box} p-2 text-center text-sm break-all text-muted-foreground`}
      >
        {photo.file.name}
      </span>
    );
  }

  return (
    <img
      src={photo.previewUrl}
      alt=""
      className={`${box} object-cover`}
      onError={() => setIsBroken(true)}
    />
  );
}
