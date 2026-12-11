import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';

import { CredentialsRefusedError, enter } from '@/api/access';
import { getProblem } from '@/api/problem';
import { setSession } from '@/api/session-cache';
import { useApiAction } from '@/api/use-api-action';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';

import { CenteredPage } from './CenteredPage';

/**
 * What a person sees before entering (FR-408, FR-411). The address holds the code of a personal link after `#`. Opening
 * it sends nothing; only the button does.
 */
export function EntryPage() {
  const { t } = useTranslation();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { run, isRunning, error } = useApiAction();
  const isRefused = error instanceof CredentialsRefusedError;
  const code = hash.slice(1);

  function enterApp() {
    void run(() => enter(code), {
      // The page that replaces this one removes the code from the address (SessionGate)
      onSuccess: (session) => setSession(queryClient, session),
      onFailure: (failure) => {
        // Another link may have been pasted meanwhile, and that one still has to be tried
        const isStillHere = window.location.hash === hash;
        if (failure instanceof CredentialsRefusedError && isStillHere) {
          void navigate('/', { replace: true });
        }
      },
    });
  }

  return (
    <CenteredPage>
      <h1 className="text-2xl font-bold">{t('entry.title')}</h1>
      {code === '' ? (
        <EntryMessage isRefused={isRefused} />
      ) : (
        <>
          <p className="text-lg">{t('entry.ready')}</p>
          <Button type="button" size="lg" className="w-full" onClick={enterApp}>
            {isRunning === true ? t('entry.entering') : t('entry.enter')}
          </Button>
          {error !== null && isRefused === false && (
            <ErrorMessage className="text-lg">
              {getProblem(error) === 'tooManyAttempts'
                ? t('entry.tooManyAttempts')
                : t('entry.connection')}
            </ErrorMessage>
          )}
        </>
      )}
    </CenteredPage>
  );
}

function EntryMessage({ isRefused }: { isRefused: boolean }) {
  const { t } = useTranslation();

  return isRefused === true ? (
    <ErrorMessage className="text-lg">{t('entry.refused')}</ErrorMessage>
  ) : (
    <p className="text-lg">{t('entry.askForLink')}</p>
  );
}
