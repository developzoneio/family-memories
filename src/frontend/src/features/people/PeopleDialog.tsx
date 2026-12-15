import { useTranslation } from 'react-i18next';

import { type Person, replaceLink, revokeAccess } from '@/api/people';
import { ConfirmDialog } from '@/components/ConfirmDialog';

import { LinkDialog } from './LinkDialog';
import { RenameDialog } from './RenameDialog';
import { useRefreshPeople } from './use-people';

export type OpenDialog =
  | { kind: 'rename' | 'replace' | 'revoke'; person: Person }
  | { kind: 'link'; name: string; code: string };

type PeopleDialogProps = {
  dialog: OpenDialog;
  onRenamed: (name: string) => void;
  onNewLink: (name: string, code: string) => void;
  onRevoked: (name: string) => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
};

/** The one dialog that is open on the management page. */
export function PeopleDialog({
  dialog,
  onRenamed,
  onNewLink,
  onRevoked,
  onClose,
  onCloseAutoFocus,
}: PeopleDialogProps) {
  const { t } = useTranslation();
  const refresh = useRefreshPeople();

  if (dialog.kind === 'link') {
    return (
      <LinkDialog
        name={dialog.name}
        code={dialog.code}
        onClose={onClose}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    );
  }

  const { person } = dialog;
  const { id, name } = person;
  switch (dialog.kind) {
    case 'rename':
      return (
        <RenameDialog
          person={person}
          onRenamed={onRenamed}
          onClose={onClose}
          onCloseAutoFocus={onCloseAutoFocus}
        />
      );
    case 'replace':
      return (
        <ConfirmDialog
          question={t('people.replaceQuestion', { name })}
          warning={t('people.replaceWarning', { name })}
          confirmLabel={t('people.replace')}
          action={() => replaceLink(id)}
          onDone={(code) => {
            refresh();
            onNewLink(name, code);
          }}
          onFailure={refresh}
          onClose={onClose}
          onCloseAutoFocus={onCloseAutoFocus}
        />
      );
    case 'revoke':
      return (
        <ConfirmDialog
          question={t('people.revokeQuestion', { name })}
          warning={t('people.revokeWarning', { name })}
          confirmLabel={t('people.revoke')}
          action={() => revokeAccess(id)}
          onDone={() => {
            refresh();
            onRevoked(name);
          }}
          onFailure={refresh}
          onClose={onClose}
          onCloseAutoFocus={onCloseAutoFocus}
        />
      );
  }
}
