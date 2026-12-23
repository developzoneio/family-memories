import type { ReactNode } from 'react';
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

type ConfirmDialogProps<T> = {
  question: string;
  warning: string;
  confirmLabel: string;
  action: () => Promise<T>;
  onDone: (result: T) => void;
  onFailure?: (error: unknown) => void;
  /** One text for every failure, or a text for each. */
  errorMessage?: string | ((error: unknown) => string);
  /** A choice to make before confirming. */
  children?: ReactNode;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
};

/** Asks before a change and stays open when the change fails. */
export function ConfirmDialog<T>({
  question,
  warning,
  confirmLabel,
  action,
  onDone,
  onFailure,
  errorMessage,
  children,
  onClose,
  onCloseAutoFocus,
}: ConfirmDialogProps<T>) {
  const { t } = useTranslation();
  const { run, isRunning, error } = useApiAction();

  function confirm() {
    void run(action, {
      onSuccess: onDone,
      onFailure,
    });
  }

  function describe(failure: unknown) {
    if (typeof errorMessage === 'function') {
      return errorMessage(failure);
    }

    return errorMessage ?? t(`problems.${getProblem(failure)}`);
  }

  return (
    <AlertDialog open onOpenChange={onClose}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogTitle>{question}</AlertDialogTitle>
        <AlertDialogDescription>{warning}</AlertDialogDescription>
        {children}
        {error !== null && <ErrorMessage>{describe(error)}</ErrorMessage>}
        <div className="flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button type="button" variant="outline">
              {t('people.cancel')}
            </Button>
          </AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={isRunning}
            onClick={confirm}
          >
            {isRunning === true ? t('people.working') : confirmLabel}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
