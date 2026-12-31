import { useQueryClient } from '@tanstack/react-query';
import { memo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { Post } from '@/api/posts';
import { Avatar } from '@/components/Avatar';
import { refreshMyPhotos } from '@/features/photos';

import { DeletePostDialog } from './DeletePostDialog';
import { EditPostDialog } from './EditPostDialog';
import { describePostTime, formatDay, isAnotherDay } from './format-post-time';
import { removePost } from './post-cache';
import { PostActivity } from './PostActivity';
import { PostCaption } from './PostCaption';
import { PostMenu } from './PostMenu';
import { PostPhotos } from './PostPhotos';
import { useLivePost } from './use-live-post';

/** Why a post leaves the page: the person deleted it, or it turned out to be gone already. */
export type PostRemoval = 'deleted' | 'gone';

type PostCardProps = {
  post: Post;
  /** The first post of the page, whose photos load before those of the others (DEC-711). */
  isFirst: boolean;
  /** The photos wait for those of the first post. */
  arePhotosHeld?: boolean;
  /** Each photo on the card has loaded, or cannot. Must stay the same function too. */
  onPhotosSettled?: () => void;
  /** Receives each photo that leaves the page. Must stay the same function too. */
  onPhotoLeft?: (photoId: string, image: HTMLImageElement) => void;
  /** The comments are open from the start, on the page of the post. */
  startsWithComments?: boolean;
  /** Called before the post is taken off the page. */
  onRemoved: (reason: PostRemoval) => void;
};

/**
 * A post: author, time, its date if it is another day, caption, photos and what the family says to it (plan §7). Home may
 * hold hundreds of them, so a card is rendered again only when its own post changes (DEC-711). `onRemoved` must therefore stay the same function.
 */
export const PostCard = memo(function PostCard({
  post,
  isFirst,
  arePhotosHeld = false,
  onPhotosSettled,
  onPhotoLeft,
  startsWithComments = false,
  onRemoved,
}: PostCardProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  useLivePost(post);
  const posted = describePostTime(post.createdAt);

  function remove(reason: PostRemoval) {
    setDialog(null);
    onRemoved(reason);
    removePost(queryClient, post.id);
    refreshMyPhotos(queryClient);
  }

  function returnFocus(event: Event) {
    event.preventDefault();
    menuButton.current?.focus();
  }

  return (
    <article
      aria-label={t('posts.postLabel', { author: post.author })}
      className="min-w-0 space-y-3 rounded-card border bg-card p-4"
    >
      <header className="@container/person">
        <div className="flex items-start gap-x-2">
          <Avatar name={post.author} className="my-0.5" />
          <div className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-3">
            <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">
              <bdi>{post.author}</bdi>
            </p>
            <Link
              to={`/posts/${encodeURIComponent(post.id)}`}
              className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t(`posts.postedAt.${posted.kind}`, {
                time: posted.time,
                date: posted.date,
              })}
            </Link>
            {isAnotherDay(post.date, post.createdAt) && (
              <p className="text-sm text-muted-foreground">
                {t('posts.postDate', { date: formatDay(post.date) })}
              </p>
            )}
            {post.isEdited && (
              <p className="text-sm text-muted-foreground">
                {t('posts.edited')}
              </p>
            )}
          </div>
          <div className="ml-auto shrink-0">
            <PostMenu
              post={post}
              buttonRef={menuButton}
              onEdit={() => setDialog('edit')}
              onDelete={() => setDialog('delete')}
            />
          </div>
        </div>
      </header>
      {post.caption !== null && <PostCaption text={post.caption} />}
      <PostPhotos
        post={post}
        isFirst={isFirst}
        isHeld={arePhotosHeld}
        onSettled={onPhotosSettled}
        onPhotoLeft={onPhotoLeft}
        onEmptied={() => remove('deleted')}
      />
      <PostActivity
        post={post}
        startsWithComments={startsWithComments}
        onPostGone={() => remove('gone')}
      />
      {dialog === 'edit' && (
        <EditPostDialog
          post={post}
          onGone={() => remove('gone')}
          onClose={() => setDialog(null)}
          onCloseAutoFocus={returnFocus}
        />
      )}
      {dialog === 'delete' && (
        <DeletePostDialog
          post={post}
          onDeleted={() => remove('deleted')}
          onClose={() => setDialog(null)}
          onCloseAutoFocus={returnFocus}
        />
      )}
    </article>
  );
});
