import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { deletePost, getChangeProblem, type Post } from '@/api/posts';
import { ConfirmDialog } from '@/components/ConfirmDialog';

import { reloadPost } from './post-cache';

type DeletePostDialogProps = {
  post: Post;
  onDeleted: () => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
};

/**
 * Asks before a post is deleted. The Admin, for a person whose access was revoked, also chooses what happens to the
 * photos; they are kept unless the Admin says otherwise (FR-708).
 */
export function DeletePostDialog({
  post,
  onDeleted,
  onClose,
  onCloseAutoFocus,
}: DeletePostDialogProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const name = useId();
  const [choice, setChoice] = useState<'keep' | 'delete'>('keep');
  // Only the Admin is told whether the author is revoked
  const canChoose = post.isAuthorRevoked === true;
  // The author may get access again while this is open, and the photos are then kept
  const photos = canChoose ? choice : 'keep';
  const choices = [
    { value: 'keep', label: t('posts.keepPhotos') },
    { value: 'delete', label: t('posts.deletePhotos') },
  ] as const;

  return (
    <ConfirmDialog
      question={t('posts.deleteTitle')}
      warning={
        photos === 'delete'
          ? t('posts.deleteWithPhotosWarning')
          : t('posts.deleteWarning')
      }
      confirmLabel={t('posts.delete')}
      action={() => deletePost(post.id, photos)}
      onDone={onDeleted}
      onFailure={(error) => {
        if (getChangeProblem(error) === 'author_has_access') {
          void reloadPost(queryClient, post.id);
        }
      }}
      errorMessage={(error) =>
        getChangeProblem(error) === 'author_has_access'
          ? t('posts.authorHasAccess')
          : t('posts.deleteFailed')
      }
      onClose={onClose}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      {canChoose && (
        <fieldset>
          <legend className="font-medium">{t('posts.photosChoice')}</legend>
          {choices.map(({ value, label }) => (
            <label key={value} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name={name}
                className="size-5 accent-primary"
                checked={choice === value}
                onChange={() => setChoice(value)}
              />
              {label}
            </label>
          ))}
        </fieldset>
      )}
    </ConfirmDialog>
  );
}
