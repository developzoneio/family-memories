import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { Post } from '@/api/posts';

import { describePostTime, formatDay, isAnotherDay } from './format-post-time';
import { PostCaption } from './PostCaption';
import { PostPhotos } from './PostPhotos';
import { useLivePost } from './use-live-post';

/** A post: author, time, its date if it is another day, caption and photos (plan §7). */
export function PostCard({ post }: { post: Post }) {
  const { t } = useTranslation();
  useLivePost(post);
  const posted = describePostTime(post.createdAt);

  return (
    <article
      aria-label={t('posts.postLabel', { author: post.author })}
      className="min-w-0 space-y-3 rounded-card border bg-card p-4"
    >
      <header className="flex flex-wrap items-center gap-x-3">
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
      </header>
      {post.caption !== null && <PostCaption text={post.caption} />}
      <PostPhotos post={post} />
    </article>
  );
}
