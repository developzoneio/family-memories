import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

export function UploadLeaveDialog({
  onStay,
  onLeave,
}: {
  onStay: () => void;
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const trigger = useRef<HTMLElement | null>(null);

  return (
    <AlertDialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) onStay();
      }}
    >
      <AlertDialogContent
        onOpenAutoFocus={() => {
          trigger.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
        }}
        onCloseAutoFocus={(event) => {
          if (trigger.current?.isConnected) {
            event.preventDefault();
            trigger.current.focus();
          }
        }}
      >
        <AlertDialogTitle>{t('photos.leaveTitle')}</AlertDialogTitle>
        <AlertDialogDescription>
          {t('photos.leaveWarning')}
        </AlertDialogDescription>
        <div className="flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button type="button" variant="outline">
              {t('photos.stay')}
            </Button>
          </AlertDialogCancel>
          <Button type="button" variant="destructive" onClick={onLeave}>
            {t('photos.leave')}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
