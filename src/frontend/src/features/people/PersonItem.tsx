import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import type { Person } from '@/api/people';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { formatTime } from './format-time';

type PersonItemProps = {
  person: Person;
  onRename: () => void;
  onReplace: () => void;
  onRevoke: () => void;
  onGiveBack: () => void;
};

const STATE_CLASSES = {
  NeverEntered: 'bg-warm',
  Active: 'bg-accent',
  Revoked: 'bg-muted text-muted-foreground',
};

export function PersonItem({
  person,
  onRename,
  onReplace,
  onRevoke,
  onGiveBack,
}: PersonItemProps) {
  const { t } = useTranslation();
  const nameId = useId();
  const { name, state, lastUsedAt } = person;

  return (
    <li
      aria-labelledby={nameId}
      className="@container/person space-y-3 rounded-card border bg-card p-4"
    >
      <div className="flex items-start gap-x-3">
        <Avatar name={name} />
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span id={nameId} className="min-w-0 font-bold break-words">
              {name}
            </span>
            <span
              className={cn(
                'rounded-pill px-2.5 py-0.5 text-sm font-medium',
                STATE_CLASSES[state],
              )}
            >
              {t(`people.state.${state}`)}
            </span>
          </div>
          {lastUsedAt !== null && (
            <p className="text-sm text-muted-foreground">
              {t('people.lastUsed', { time: formatTime(lastUsedAt) })}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          aria-label={t('people.renameOf', { name })}
          onClick={onRename}
        >
          {t('people.rename')}
        </Button>
        {state === 'Revoked' ? (
          <Button
            type="button"
            variant="outline"
            aria-label={t('people.giveBackTo', { name })}
            onClick={onGiveBack}
          >
            {t('people.giveBack')}
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              aria-label={t('people.replaceOf', { name })}
              onClick={onReplace}
            >
              {t('people.replace')}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="text-destructive"
              aria-label={t('people.revokeOf', { name })}
              onClick={onRevoke}
            >
              {t('people.revoke')}
            </Button>
          </>
        )}
      </div>
    </li>
  );
}
