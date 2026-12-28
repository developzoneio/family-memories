import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';

import { isPostGone } from '@/api/posts';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/ui/button';

import { PostCard, type PostRemoval } from './PostCard';
import { usePost } from './use-post';

/** One post at its own address, `/posts/{id}` (plan §7). */
export function PostPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const post = usePost(id);
  const navigate = useNavigate();
  const isGone = post.isError && isPostGone(post.error);

  // A post that is gone already is said here; after a deletion, Home says so
  function removed(reason: PostRemoval) {
    if (reason === 'deleted') {
      void navigate('/', { replace: true, state: { deleted: true } });
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('posts.postTitle')}</h1>
      {post.isPending && <p role="status">{t('posts.loading')}</p>}
      {isGone && (
        <div className="space-y-3">
          <p>{t('posts.gone')}</p>
          <Button asChild variant="outline">
            <Link to="/">{t('posts.backHome')}</Link>
          </Button>
        </div>
      )}
      {post.isError && isGone === false && (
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
      {post.data !== undefined && isGone === false && (
        <PostCard
          post={post.data}
          isFirst
          startsWithComments
          onRemoved={removed}
        />
      )}
    </div>
  );
}
