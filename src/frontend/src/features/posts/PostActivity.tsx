import { MessageCircleIcon } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Post } from '@/api/posts';
import { Button } from '@/components/ui/button';

import { type CommentDraft, EMPTY_DRAFT } from './comment-draft';
import { Comments } from './Comments';

type PostActivityProps = {
  post: Post;
  /** On the page of the post, its comments are open from the start. */
  startsOpen: boolean;
  /** The post was deleted meanwhile. */
  onPostGone: () => void;
};

/** What the family says to a post. What a button opens lies below it, so the button does not move under the finger. */
export function PostActivity({
  post,
  startsOpen,
  onPostGone,
}: PostActivityProps) {
  const { t } = useTranslation();
  const commentsId = useId();
  const [isOpen, setIsOpen] = useState(startsOpen);
  const [draft, setDraft] = useState<CommentDraft>(EMPTY_DRAFT);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button
          ref={toggle}
          type="button"
          variant="outline"
          aria-expanded={isOpen}
          aria-controls={isOpen ? commentsId : undefined}
          onClick={() => setIsOpen((before) => before === false)}
        >
          <MessageCircleIcon aria-hidden="true" />
          {post.commentCount === 0
            ? t('comments.title')
            : t('comments.titleWithCount', { count: post.commentCount })}
        </Button>
      </div>
      {isOpen && (
        <Comments
          id={commentsId}
          postId={post.id}
          draft={draft}
          onDraftChange={setDraft}
          onDeleted={() => toggle.current?.focus()}
          onPostGone={onPostGone}
        />
      )}
    </div>
  );
}
