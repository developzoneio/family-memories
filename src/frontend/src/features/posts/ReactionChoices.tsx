import { useTranslation } from 'react-i18next';

import { REACTION_KINDS, type ReactionKind } from '@/api/reactions';
import { Button } from '@/components/ui/button';

import { REACTION_EMOJI } from './reaction-kinds';

type ReactionChoicesProps = {
  id: string;
  own: ReactionKind | null;
  /** The chosen one again removes it, which is `null`. */
  onChoose: (kind: ReactionKind | null) => void;
};

/** The five reactions, as buttons with their names (FR-714, NFR-707). */
export function ReactionChoices({ id, own, onChoose }: ReactionChoicesProps) {
  const { t } = useTranslation();

  return (
    <div
      id={id}
      role="group"
      aria-label={t('reactions.choose')}
      className="flex flex-wrap gap-2"
    >
      {REACTION_KINDS.map((kind) => (
        <Button
          key={kind}
          type="button"
          variant="outline"
          aria-pressed={kind === own}
          className="px-3 aria-pressed:border-primary aria-pressed:bg-accent"
          onClick={() => onChoose(kind === own ? null : kind)}
        >
          <span aria-hidden="true">{REACTION_EMOJI[kind]}</span>
          {t(`reactions.kinds.${kind}`)}
        </Button>
      ))}
    </div>
  );
}
