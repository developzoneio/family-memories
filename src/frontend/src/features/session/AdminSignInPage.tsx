import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { CredentialsRefusedError, signIn } from '@/api/access';
import { getProblem } from '@/api/problem';
import { setSession } from '@/api/session-cache';
import { useApiAction } from '@/api/use-api-action';
import { ErrorMessage } from '@/components/ErrorMessage';
import { TextField } from '@/components/TextField';
import { Button } from '@/components/ui/button';
import { z } from '@/lib/zod';

import { CenteredPage } from './CenteredPage';

type Credentials = {
  username: string;
  password: string;
};

const usernameSchema = z.string().trim().min(1);
// Not trimmed: a space may be part of the password
const passwordSchema = z.string().min(1);

/** Where the Admin signs in (FR-415). */
export function AdminSignInPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { run, isRunning, error } = useApiAction();
  const { register, handleSubmit, resetField, setFocus, formState } =
    useForm<Credentials>({ defaultValues: { username: '', password: '' } });

  const usernameField = register('username', {
    validate: (value) =>
      usernameSchema.safeParse(value).success || t('signIn.usernameRequired'),
  });
  const passwordField = register('password', {
    validate: (value) =>
      passwordSchema.safeParse(value).success || t('signIn.passwordRequired'),
  });

  const submit = handleSubmit(({ username, password }) => {
    void run(() => signIn(username, password), {
      onSuccess: (session) => setSession(queryClient, session),
      onFailure: (failure) => {
        if (failure instanceof CredentialsRefusedError) {
          resetField('password');
          setFocus('password');
        }
      },
    });
  });

  function getMessage() {
    if (error instanceof CredentialsRefusedError) {
      return t('signIn.refused');
    }

    return getProblem(error) === 'tooManyAttempts'
      ? t('signIn.tooManyAttempts')
      : t('signIn.connection');
  }

  return (
    <CenteredPage>
      <h1 className="text-2xl font-bold">{t('signIn.title')}</h1>
      {/* If the script failed, the browser's own submission must not put the password in the address. */}
      <form
        method="post"
        className="space-y-4"
        onSubmit={(event) => void submit(event)}
      >
        <TextField
          label={t('signIn.username')}
          error={formState.errors.username?.message}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          {...usernameField}
        />
        <TextField
          label={t('signIn.password')}
          error={formState.errors.password?.message}
          type="password"
          autoComplete="current-password"
          {...passwordField}
        />
        {error !== null && <ErrorMessage>{getMessage()}</ErrorMessage>}
        <Button type="submit" size="lg" className="w-full">
          {isRunning === true ? t('signIn.submitting') : t('signIn.submit')}
        </Button>
      </form>
    </CenteredPage>
  );
}
