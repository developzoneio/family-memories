import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type Comment, deleteComment } from '@/api/comments';
import { isPostGone } from '@/api/posts';
import { Avatar } from '@/components/Avatar';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';

import type { CommentDraft } from './comment-draft';
import { CommentForm } from './CommentForm';
import { describePostTime } from './format-post-time';
import { changeComments, useComments } from './use-comments';

type CommentsProps = {
  id: string;
  postId: string;
  draft: CommentDraft;
  onDraftChange: (draft: CommentDraft) => void;
  /** The focus goes back to the button of the comments, once the comment that had it is gone. */
  onDeleted: () => void;
  /** The post was deleted meanwhile. */
  onPostGone: () => void;
};

/** The comments under a post, oldest first, and the field for a new one (FR-712, FR-713). */
export function Comments({
  id,
  postId,
  draft,
  onDraftChange,
  onDeleted,
  onPostGone,
}: CommentsProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const comments = useComments(postId);
  const [asked, setAsked] = useState<Comment | null>(null);
  const [isDeleted, setIsDeleted] = useState(false);
  const askedButton = useRef<HTMLButtonElement>(null);
  const isGone = isPostGone(comments.error);
  const leave = useEffectEvent(onPostGone);

  useEffect(() => {
    if (isGone) {
      leave();
    }
  }, [isGone]);

  function returnFocus(event: Event) {
    event.preventDefault();
    if (askedButton.current?.isConnected === true) {
      askedButton.current.focus();
    } else {
      onDeleted();
    }
  }

  async function finishDelete(deleted: Comment) {
    setIsDeleted(true);
    await changeComments(queryClient, postId, (before) =>
      before.filter((comment) => comment.id !== deleted.id),
    );
    setAsked(null);
  }

  return (
    <section id={id} aria-label={t('comments.title')} className="space-y-3">
      {comments.isPending && <p role="status">{t('comments.loading')}</p>}
      {comments.isError && comments.data === undefined && isGone === false && (
        <div className="flex flex-wrap items-center gap-3">
          <ErrorMessage>{t('comments.loadFailed')}</ErrorMessage>
          <Button
            type="button"
            variant="outline"
            onClick={() => void comments.refetch()}
          >
            {t('comments.retry')}
          </Button>
        </div>
      )}
      {comments.data?.length === 0 && (
        <p className="text-muted-foreground">{t('comments.empty')}</p>
      )}
      {comments.data !== undefined && comments.data.length > 0 && (
        <ul className="space-y-3">
          {comments.data.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              onDelete={(button) => {
                askedButton.current = button;
                setIsDeleted(false);
                setAsked(comment);
              }}
            />
          ))}
        </ul>
      )}
      {isDeleted && <p role="status">{t('comments.deleted')}</p>}
      <CommentForm
        postId={postId}
        draft={draft}
        onChange={(changed) => {
          setIsDeleted(false);
          onDraftChange(changed);
        }}
        onPostGone={onPostGone}
      />
      {asked !== null && (
        <ConfirmDialog
          question={t('comments.deleteTitle')}
          warning={t('comments.deleteWarning')}
          confirmLabel={t('comments.delete')}
          action={() => deleteComment(asked.id)}
          onDone={() => finishDelete(asked)}
          errorMessage={t('comments.deleteFailed')}
          onClose={() => setAsked(null)}
          onCloseAutoFocus={returnFocus}
        />
      )}
    </section>
  );
}

type CommentItemProps = {
  comment: Comment;
  onDelete: (button: HTMLButtonElement) => void;
};

/** A comment as it was typed: its text is never read as formatting (NFR-702). */
function CommentItem({ comment, onDelete }: CommentItemProps) {
  const { t } = useTranslation();
  const written = describePostTime(comment.createdAt);

  return (
    <li className="@container/person rounded-control bg-muted px-3 py-2">
      <div className="flex items-start gap-x-2">
        <Avatar name={comment.author} size="small" className="my-1.5" />
        <div className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-3">
          <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">
            <bdi>{comment.author}</bdi>
          </p>
          <p className="text-sm text-muted-foreground">
            {t(`posts.postedAt.${written.kind}`, {
              time: written.time,
              date: written.date,
            })}
          </p>
        </div>
        {comment.canDelete && (
          <Button
            type="button"
            variant="ghost"
            className="ml-auto"
            aria-label={t('comments.deleteLabel', { author: comment.author })}
            onClick={(event) => onDelete(event.currentTarget)}
          >
            {t('comments.delete')}
          </Button>
        )}
      </div>
      <p
        data-slot="text"
        className="whitespace-pre-wrap [overflow-wrap:anywhere]"
      >
        {comment.text}
      </p>
    </li>
  );
}
