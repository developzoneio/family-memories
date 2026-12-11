import { useTranslation } from 'react-i18next';

import { getProblem } from '@/api/problem';
import { useApiAction } from '@/api/use-api-action';
import { ErrorMessage } from '@/components/ErrorMessage';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

import { useRefreshPeople } from './use-people';

type ConfirmDialogProps<T> = {
  question: string;
  warning: string;
  confirmLabel: string;
  action: () => Promise<T>;
  onDone: (result: T) => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
};

/** Asks before a change that puts a person out. It stays open when the change fails. */
export function ConfirmDialog<T>({
  question,
  warning,
  confirmLabel,
  action,
  onDone,
  onClose,
  onCloseAutoFocus,
}: ConfirmDialogProps<T>) {
  const { t } = useTranslation();
  const refresh = useRefreshPeople();
  const { run, isRunning, error } = useApiAction();

  function confirm() {
    void run(action, {
      onSuccess: (result) => {
        refresh();
        onDone(result);
      },
      onFailure: refresh,
    });
  }

  return (
    <AlertDialog open onOpenChange={onClose}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogTitle>{question}</AlertDialogTitle>
        <AlertDialogDescription>{warning}</AlertDialogDescription>
        {error !== null && (
          <ErrorMessage>{t(`problems.${getProblem(error)}`)}</ErrorMessage>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button type="button" variant="outline">
              {t('people.cancel')}
            </Button>
          </AlertDialogCancel>
          <Button type="button" variant="destructive" onClick={confirm}>
            {isRunning === true ? t('people.working') : confirmLabel}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
