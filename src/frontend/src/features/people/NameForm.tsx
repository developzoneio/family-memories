import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { getProblem } from '@/api/problem';
import { ErrorMessage } from '@/components/ErrorMessage';
import { TextField } from '@/components/TextField';
import { Button } from '@/components/ui/button';
import { z } from '@/lib/zod';

// The same rule as the API's
const nameSchema = z.string().trim().min(1).max(60);

type NameFormProps = {
  defaultName?: string;
  submitLabel: string;
  isRunning: boolean;
  error: unknown;
  onSubmit: (name: string) => void;
};

export function NameForm({
  defaultName = '',
  submitLabel,
  isRunning,
  error,
  onSubmit,
}: NameFormProps) {
  const { t } = useTranslation();
  const { register, handleSubmit, formState } = useForm({
    defaultValues: { name: defaultName },
  });
  const nameField = register('name', {
    validate: (value) =>
      nameSchema.safeParse(value).success || t('people.nameInvalid'),
  });
  const submit = handleSubmit(({ name }) => onSubmit(nameSchema.parse(name)));

  return (
    <form
      method="post"
      className="space-y-4"
      onSubmit={(event) => void submit(event)}
    >
      <TextField
        label={t('people.name')}
        error={formState.errors.name?.message}
        autoComplete="off"
        {...nameField}
      />
      {error !== null && (
        <ErrorMessage>{t(`problems.${getProblem(error)}`)}</ErrorMessage>
      )}
      <Button type="submit" className="w-full tablet:w-auto">
        {isRunning === true ? t('people.working') : submitLabel}
      </Button>
    </form>
  );
}
