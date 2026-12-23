import { useTranslation } from 'react-i18next';

import { deletePhoto, isPhotoChanged, type PhotoWarning } from '@/api/photos';
import { ConfirmDialog } from '@/components/ConfirmDialog';

const WARNINGS = {
  unposted: 'photos.deleteWarning',
  posted: 'photos.deletePostedWarning',
  last: 'photos.deleteLastWarning',
} as const;

type DeletePhotoDialogProps = {
  photoId: string;
  /** Worked out from what the page shows; it changes when the page loads that again. */
  warning: PhotoWarning;
  onDeleted: () => void;
  /** Loads again what the warning was worked out from. */
  onFailure: () => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
};

/**
 * Asks before a photo is deleted for good, saying what goes with it (FR-709). The API refuses a warning that is out of
 * date; the dialog then stays, with the new warning, for the person to confirm again.
 */
export function DeletePhotoDialog({
  photoId,
  warning,
  onDeleted,
  onFailure,
  onClose,
  onCloseAutoFocus,
}: DeletePhotoDialogProps) {
  const { t } = useTranslation();

  return (
    <ConfirmDialog
      question={t('photos.deleteTitle')}
      warning={t(WARNINGS[warning])}
      confirmLabel={t('photos.delete')}
      action={() => deletePhoto(photoId, warning)}
      onDone={onDeleted}
      onFailure={onFailure}
      errorMessage={(error) =>
        isPhotoChanged(error)
          ? t('photos.photoChanged')
          : t('photos.actionFailed')
      }
      onClose={onClose}
      onCloseAutoFocus={onCloseAutoFocus}
    />
  );
}
