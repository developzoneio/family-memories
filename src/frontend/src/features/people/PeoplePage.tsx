import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type Person, replaceLink } from '@/api/people';
import { getProblem } from '@/api/problem';
import { useApiAction } from '@/api/use-api-action';
import { ErrorMessage } from '@/components/ErrorMessage';
import { PhotoStorage } from '@/features/photos/PhotoStorage';

import { AddPerson } from './AddPerson';
import { type OpenDialog, PeopleDialog } from './PeopleDialog';
import { PeopleList } from './PeopleList';
import { useRefreshPeople } from './use-people';

/** Where the Admin decides who may enter (SPEC-004 US-402, US-403). */
export function PeoplePage() {
  const { t } = useTranslation();
  const refresh = useRefreshPeople();
  const { run, error } = useApiAction();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [notice, setNotice] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Where the keyboard continues when the dialog closes
  const returnFocusRef = useRef<HTMLElement | null>(null);

  function ask(kind: 'rename' | 'replace' | 'revoke', person: Person) {
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    setNotice('');
    setDialog({ kind, person });
  }

  function handleRenamed(name: string) {
    setNotice(t('people.renamed', { name }));
    setDialog(null);
  }

  function handleNewLink(name: string, code: string) {
    // The button that led here may be gone, so the keyboard continues from the list
    returnFocusRef.current = headingRef.current;
    setNotice('');
    setDialog({ kind: 'link', name, code });
  }

  function handleRevoked(name: string) {
    returnFocusRef.current = headingRef.current;
    setNotice(t('people.revoked', { name }));
    setDialog(null);
  }

  function giveBack({ id, name }: Person) {
    setNotice('');
    void run(() => replaceLink(id), {
      onSuccess: (code) => {
        refresh();
        handleNewLink(name, code);
      },
      onFailure: refresh,
    });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold">{t('people.title')}</h1>
        <p className="text-muted-foreground">{t('people.description')}</p>
      </div>
      <PhotoStorage />
      <AddPerson onAdded={handleNewLink} />
      <section className="space-y-4">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-bold outline-none"
        >
          {t('people.listTitle')}
        </h2>
        <p role="status" className="font-medium empty:hidden">
          {notice}
        </p>
        {error !== null && (
          <ErrorMessage>{t(`problems.${getProblem(error)}`)}</ErrorMessage>
        )}
        <PeopleList
          onRename={(person) => ask('rename', person)}
          onReplace={(person) => ask('replace', person)}
          onRevoke={(person) => ask('revoke', person)}
          onGiveBack={giveBack}
        />
      </section>
      {dialog !== null && (
        <PeopleDialog
          dialog={dialog}
          onRenamed={handleRenamed}
          onNewLink={handleNewLink}
          onRevoked={handleRevoked}
          onClose={() => setDialog(null)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocusRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}
