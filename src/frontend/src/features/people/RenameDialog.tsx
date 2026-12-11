import { useTranslation } from 'react-i18next';

import { type Person, renamePerson } from '@/api/people';
import { useApiAction } from '@/api/use-api-action';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

import { NameForm } from './NameForm';
import { useRefreshPeople } from './use-people';

type RenameDialogProps = {
  person: Person;
  onRenamed: (name: string) => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
};

export function RenameDialog({
  person,
  onRenamed,
  onClose,
  onCloseAutoFocus,
}: RenameDialogProps) {
  const { t } = useTranslation();
  const refresh = useRefreshPeople();
  const { run, isRunning, error } = useApiAction();

  function rename(name: string) {
    void run(() => renamePerson(person.id, name), {
      onSuccess: () => {
        refresh();
        onRenamed(name);
      },
      onFailure: refresh,
    });
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        closeLabel={t('people.close')}
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogTitle>{t('people.renameOf', { name: person.name })}</DialogTitle>
        <NameForm
          defaultName={person.name}
          submitLabel={t('people.renameSave')}
          isRunning={isRunning}
          error={error}
          onSubmit={rename}
        />
      </DialogContent>
    </Dialog>
  );
}
