import { useEffect, useEffectEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { isPostGone } from '@/api/posts';
import { REACTION_KINDS } from '@/api/reactions';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

import { REACTION_EMOJI } from './reaction-kinds';
import { useReactions } from './use-reactions';

type ReactionsDialogProps = {
  postId: string;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  /** The post was deleted meanwhile. */
  onPostGone: () => void;
};

/** Who chose what, by reaction (FR-714). */
export function ReactionsDialog({
  postId,
  onClose,
  onCloseAutoFocus,
  onPostGone,
}: ReactionsDialogProps) {
  const { t } = useTranslation();
  const { data, error, isPending, refetch } = useReactions(postId);
  const isGone = isPostGone(error);
  const leave = useEffectEvent(onPostGone);
  const groups = REACTION_KINDS.map((kind) => ({
    kind,
    people: (data ?? []).filter((reaction) => reaction.kind === kind),
  })).filter(({ people }) => people.length > 0);

  useEffect(() => {
    if (isGone) {
      leave();
    }
  }, [isGone]);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        closeLabel={t('reactions.close')}
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogTitle>{t('reactions.title')}</DialogTitle>
        {isPending && <p role="status">{t('reactions.loading')}</p>}
        {error !== null && data === undefined && isGone === false && (
          <div className="flex flex-wrap items-center gap-3">
            <ErrorMessage>{t('reactions.loadFailed')}</ErrorMessage>
            <Button
              type="button"
              variant="outline"
              onClick={() => void refetch()}
            >
              {t('reactions.retry')}
            </Button>
          </div>
        )}
        {data !== undefined && groups.length === 0 && (
          <p className="text-muted-foreground">{t('reactions.nobody')}</p>
        )}
        {groups.map(({ kind, people }) => (
          <section key={kind} className="space-y-1">
            <h3 className="flex gap-2 font-semibold">
              <span aria-hidden="true">{REACTION_EMOJI[kind]}</span>
              {t(`reactions.kinds.${kind}`)}
            </h3>
            <ul aria-label={t(`reactions.kinds.${kind}`)}>
              {people.map(({ name }, index) => (
                // Two people may have the same name, and the list has no IDs
                <li key={index} className="[overflow-wrap:anywhere]">
                  <bdi>{name}</bdi>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}
