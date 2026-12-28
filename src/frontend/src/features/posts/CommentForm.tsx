import { useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { addComment, getCommentProblem } from '@/api/comments';
import { isDefiniteRefusal, isPostGone } from '@/api/posts';
import { useApiAction } from '@/api/use-api-action';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';

import { type CommentDraft, EMPTY_DRAFT } from './comment-draft';
import { CountedTextField } from './CountedTextField';
import { changeComments } from './use-comments';

const MAX_COMMENT_LENGTH = 1000;
const COUNTER_FROM = 900;

type CommentFormProps = {
  postId: string;
  draft: CommentDraft;
  onChange: (draft: CommentDraft) => void;
  /** The post was deleted meanwhile. */
  onPostGone: () => void;
};

/** Writes a comment under a post (FR-712). */
export function CommentForm({
  postId,
  draft,
  onChange,
  onPostGone,
}: CommentFormProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const field = useRef<HTMLTextAreaElement>(null);
  const { run, isRunning } = useApiAction();

  function send(event: FormEvent) {
    event.preventDefault();
    if (isRunning) {
      return;
    }

    // The button is off while the comment is sent, so the focus would be lost there
    field.current?.focus();
    const text = draft.text.trim();
    if (text === '') {
      onChange({ ...draft, problem: 'comment_empty' });
      return;
    }
    if (text.length > MAX_COMMENT_LENGTH) {
      onChange({ ...draft, problem: 'comment_too_long' });
      return;
    }

    const requestId = draft.requestId ?? crypto.randomUUID();
    onChange({ ...draft, requestId, problem: null });
    void run(() => addComment(postId, { requestId, text }), {
      onSuccess: async (made) => {
        onChange(EMPTY_DRAFT);
        await changeComments(queryClient, postId, (before) => [
          ...before.filter(({ id }) => id !== made.id),
          made,
        ]);
      },
      onFailure: (error) => {
        if (isPostGone(error)) {
          onPostGone();
          return;
        }

        const problem = getCommentProblem(error);
        onChange({
          text: draft.text,
          requestId: isDefiniteRefusal(error) ? null : requestId,
          problem,
        });
        if (problem === 'request_reused') {
          // An earlier text did arrive; the person sees it before sending this one
          void changeComments(queryClient, postId, (before) => before);
        }
      },
    });
  }

  return (
    <form className="space-y-2" onSubmit={send}>
      <CountedTextField
        label={t('comments.write')}
        value={draft.text}
        max={MAX_COMMENT_LENGTH}
        counterFrom={COUNTER_FROM}
        rows={2}
        isReadOnly={isRunning}
        fieldRef={field}
        onChange={(text) => onChange({ ...draft, text })}
      />
      {draft.problem !== null && (
        <ErrorMessage>{t(`comments.problems.${draft.problem}`)}</ErrorMessage>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={isRunning}>
          {isRunning ? t('comments.sending') : t('comments.send')}
        </Button>
      </div>
    </form>
  );
}
