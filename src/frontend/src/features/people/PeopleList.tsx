import { useTranslation } from 'react-i18next';

import type { Person } from '@/api/people';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';

import { PersonItem } from './PersonItem';
import { usePeople } from './use-people';

type PeopleListProps = {
  onRename: (person: Person) => void;
  onReplace: (person: Person) => void;
  onRevoke: (person: Person) => void;
  onGiveBack: (person: Person) => void;
};

export function PeopleList({
  onRename,
  onReplace,
  onRevoke,
  onGiveBack,
}: PeopleListProps) {
  const { t } = useTranslation();
  const { data: people, isPending, isError, isFetching, refetch } = usePeople();

  return (
    <>
      {isPending === true && (
        <p className="text-muted-foreground">{t('people.loading')}</p>
      )}
      {isError === true && (
        <div className="space-y-2">
          <ErrorMessage>{t('people.loadFailed')}</ErrorMessage>
          <Button
            type="button"
            variant="outline"
            onClick={() => void refetch({ cancelRefetch: false })}
          >
            {isFetching === true ? t('session.retrying') : t('session.retry')}
          </Button>
        </div>
      )}
      {people?.length === 0 && (
        <p className="text-muted-foreground">{t('people.empty')}</p>
      )}
      {people !== undefined && people.length > 0 && (
        <ul className="space-y-3">
          {people.map((person) => (
            <PersonItem
              key={person.id}
              person={person}
              onRename={() => onRename(person)}
              onReplace={() => onReplace(person)}
              onRevoke={() => onRevoke(person)}
              onGiveBack={() => onGiveBack(person)}
            />
          ))}
        </ul>
      )}
    </>
  );
}
