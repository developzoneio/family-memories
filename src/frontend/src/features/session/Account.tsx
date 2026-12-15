import { useQueryClient } from '@tanstack/react-query';
import { CircleUserRoundIcon, LogOutIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { signOut } from '@/api/access';
import { setSession } from '@/api/session-cache';
import { useApiAction } from '@/api/use-api-action';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';
import { UploadLeaveDialog } from '@/features/photos/UploadLeaveDialog';

type AccountProps = {
  name: string;
  isUploading: boolean;
};

/** The name of the signed-in person, and the way out (FR-410). */
export function Account({ name, isUploading }: AccountProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { run, error } = useApiAction();
  const [confirming, setConfirming] = useState(false);

  function leave() {
    void run(signOut, { onSuccess: () => setSession(queryClient, null) });
  }

  return (
    <div className="space-y-1 border-t pt-4">
      <p className="flex min-h-11 items-center gap-2.5 px-3 font-medium">
        <CircleUserRoundIcon className="size-5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 break-words">{name}</span>
      </p>
      <Button
        type="button"
        variant="ghost"
        className="w-full justify-start gap-2.5 px-3"
        onClick={() => {
          if (isUploading) setConfirming(true);
          else leave();
        }}
      >
        <LogOutIcon aria-hidden="true" />
        {t('session.signOut')}
      </Button>
      {error !== null && (
        <ErrorMessage className="px-3">
          {t('session.signOutFailed')}
        </ErrorMessage>
      )}
      {confirming && (
        <UploadLeaveDialog
          onStay={() => setConfirming(false)}
          onLeave={() => {
            setConfirming(false);
            leave();
          }}
        />
      )}
    </div>
  );
}
