import { MessageCircleIcon, SmilePlusIcon } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Post } from '@/api/posts';
import type { ReactionKind } from '@/api/reactions';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';

import { type CommentDraft, EMPTY_DRAFT } from './comment-draft';
import { Comments } from './Comments';
import {
  countReactions,
  findOwnReaction,
  REACTION_EMOJI,
} from './reaction-kinds';
import { ReactionChoices } from './ReactionChoices';
import { ReactionsDialog } from './ReactionsDialog';
import { useReaction } from './use-reaction';

type PostActivityProps = {
  post: Post;
  /** On the page of the post, its comments are open from the start. */
  startsWithComments: boolean;
  /** The post was deleted meanwhile. */
  onPostGone: () => void;
};

/**
 * What the family says to a post: reactions and comments. What a button opens or changes lies below it, so the button
 * does not move under the finger.
 */
export function PostActivity({
  post,
  startsWithComments,
  onPostGone,
}: PostActivityProps) {
  const { t } = useTranslation();
  const choicesId = useId();
  const commentsId = useId();
  const [isChoosing, setIsChoosing] = useState(false);
  const [isWhoOpen, setIsWhoOpen] = useState(false);
  const [hasComments, setHasComments] = useState(startsWithComments);
  const [draft, setDraft] = useState<CommentDraft>(EMPTY_DRAFT);
  const reactionButton = useRef<HTMLButtonElement>(null);
  const whoButton = useRef<HTMLButtonElement>(null);
  const commentsButton = useRef<HTMLButtonElement>(null);
  const { shown, hasFailed, choose } = useReaction(post, onPostGone);
  const own = findOwnReaction(shown);
  const counts = countReactions(shown);

  function finishChoice(kind: ReactionKind | null) {
    choose(kind);
    setIsChoosing(false);
    reactionButton.current?.focus();
  }

  return (
    <div className="space-y-3">
      {/* On a phone without icons, so that both fit on one line whatever was chosen, and the post keeps its height */}
      <div className="flex flex-wrap gap-2">
        <Button
          ref={reactionButton}
          type="button"
          variant="outline"
          className="max-tablet:px-3"
          aria-expanded={isChoosing}
          aria-controls={isChoosing ? choicesId : undefined}
          aria-label={
            own === null
              ? undefined
              : t('reactions.own', { name: t(`reactions.kinds.${own}`) })
          }
          onClick={() => setIsChoosing((before) => before === false)}
        >
          {own === null ? (
            <>
              <SmilePlusIcon aria-hidden="true" className="max-tablet:hidden" />
              {t('reactions.react')}
            </>
          ) : (
            <>
              <span aria-hidden="true">{REACTION_EMOJI[own]}</span>
              {t(`reactions.kinds.${own}`)}
            </>
          )}
        </Button>
        <Button
          ref={commentsButton}
          type="button"
          variant="outline"
          className="max-tablet:px-3"
          aria-expanded={hasComments}
          aria-controls={hasComments ? commentsId : undefined}
          onClick={() => setHasComments((before) => before === false)}
        >
          <MessageCircleIcon aria-hidden="true" className="max-tablet:hidden" />
          {post.commentCount === 0
            ? t('comments.title')
            : t('comments.titleWithCount', { count: post.commentCount })}
        </Button>
      </div>
      {isChoosing && (
        <ReactionChoices id={choicesId} own={own} onChoose={finishChoice} />
      )}
      {hasFailed && <ErrorMessage>{t('reactions.notSaved')}</ErrorMessage>}
      {counts.length > 0 && (
        <Button
          ref={whoButton}
          type="button"
          variant="ghost"
          className="flex-wrap justify-start gap-x-4 px-2"
          aria-label={t('reactions.who', {
            counts: counts
              .map(
                ({ kind, count }) => `${t(`reactions.kinds.${kind}`)} ${count}`,
              )
              .join(', '),
          })}
          onClick={() => setIsWhoOpen(true)}
        >
          {counts.map(({ kind, count }) => (
            <span key={kind}>
              {REACTION_EMOJI[kind]} {count}
            </span>
          ))}
        </Button>
      )}
      {hasComments && (
        <Comments
          id={commentsId}
          postId={post.id}
          draft={draft}
          onDraftChange={setDraft}
          onDeleted={() => commentsButton.current?.focus()}
          onPostGone={onPostGone}
        />
      )}
      {isWhoOpen && (
        <ReactionsDialog
          postId={post.id}
          onClose={() => setIsWhoOpen(false)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (whoButton.current ?? reactionButton.current)?.focus();
          }}
          onPostGone={onPostGone}
        />
      )}
    </div>
  );
}
