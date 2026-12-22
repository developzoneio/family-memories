import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { isPostGone } from '@/api/posts';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';

import { PostCard } from './PostCard';
import { usePost } from './use-post';

/** One post at its own address, `/posts/{id}` (plan §7). */
export function PostPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const post = usePost(id);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('posts.postTitle')}</h1>
      {post.isPending && <p role="status">{t('posts.loading')}</p>}
      {post.isError && isPostGone(post.error) && (
        <div className="space-y-3">
          <p>{t('posts.gone')}</p>
          <Button asChild variant="outline">
            <Link to="/">{t('posts.backHome')}</Link>
          </Button>
        </div>
      )}
      {post.isError && isPostGone(post.error) === false && (
        <div className="flex flex-wrap items-center gap-3">
          <ErrorMessage>{t('posts.loadFailed')}</ErrorMessage>
          <Button
            type="button"
            variant="outline"
            onClick={() => void post.refetch()}
          >
            {t('posts.retry')}
          </Button>
        </div>
      )}
      {post.data !== undefined && <PostCard post={post.data} />}
    </div>
  );
}
