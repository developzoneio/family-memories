import { useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  changePost,
  getChangeProblem,
  isPostGone,
  type Post,
} from '@/api/posts';
import { useApiAction } from '@/api/use-api-action';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { CaptionField, MAX_CAPTION_LENGTH } from './CaptionField';
import { vietnamToday } from './format-post-time';
import { replacePost } from './post-cache';

type EditPostDialogProps = {
  post: Post;
  /** The post was deleted while the dialog was open. */
  onGone: () => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
};

/** Changes the caption and the date of a post (FR-707). */
export function EditPostDialog({
  post,
  onGone,
  onClose,
  onCloseAutoFocus,
}: EditPostDialogProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const dateId = useId();
  const { run, isRunning, error } = useApiAction();
  const [caption, setCaption] = useState(post.caption ?? '');
  const [date, setDate] = useState(post.date);
  const [isTooLong, setIsTooLong] = useState(false);

  function save(event: FormEvent) {
    event.preventDefault();
    const isOver = caption.length > MAX_CAPTION_LENGTH;
    setIsTooLong(isOver);
    if (isOver) {
      return;
    }

    void run(
      () =>
        changePost(post.id, {
          date,
          caption: caption === '' ? null : caption,
        }),
      {
        onSuccess: (fresh) => {
          replacePost(queryClient, fresh);
          onClose();
        },
        onFailure: (failure) => {
          if (isPostGone(failure)) {
            onGone();
          }
        },
      },
    );
  }

  const problem = isTooLong
    ? 'caption_too_long'
    : error === null
      ? null
      : getChangeProblem(error);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        closeLabel={t('composer.close')}
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogTitle>{t('posts.editTitle')}</DialogTitle>
        <form className="space-y-4" onSubmit={save}>
          <CaptionField value={caption} onChange={setCaption} />
          <div className="space-y-2">
            <Label htmlFor={dateId}>{t('composer.dateLabel')}</Label>
            <Input
              id={dateId}
              type="date"
              required
              max={vietnamToday()}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="w-auto"
            />
          </div>
          {problem !== null && (
            <ErrorMessage>{t(`posts.changeProblems.${problem}`)}</ErrorMessage>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {t('composer.cancel')}
            </Button>
            <Button type="submit" disabled={isRunning || date === ''}>
              {isRunning ? t('posts.saving') : t('posts.save')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
