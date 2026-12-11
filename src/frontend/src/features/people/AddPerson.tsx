import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { addPerson } from '@/api/people';
import { useApiAction } from '@/api/use-api-action';

import { NameForm } from './NameForm';
import { useRefreshPeople } from './use-people';

type AddPersonProps = {
  onAdded: (name: string, code: string) => void;
};

export function AddPerson({ onAdded }: AddPersonProps) {
  const { t } = useTranslation();
  const refresh = useRefreshPeople();
  const { run, isRunning, error } = useApiAction();
  const [addedCount, setAddedCount] = useState(0);

  function add(name: string) {
    void run(() => addPerson(name), {
      onSuccess: (code) => {
        setAddedCount((count) => count + 1);
        refresh();
        onAdded(name, code);
      },
      onFailure: refresh,
    });
  }

  return (
    <section className="space-y-4 rounded-card border bg-card p-4 tablet:p-6">
      <h2 className="text-lg font-bold">{t('people.addTitle')}</h2>
      {/* A new key empties the form. */}
      <NameForm
        key={addedCount}
        submitLabel={t('people.add')}
        isRunning={isRunning}
        error={error}
        onSubmit={add}
      />
    </section>
  );
}
