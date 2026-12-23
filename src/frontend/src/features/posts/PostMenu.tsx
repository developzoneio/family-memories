import { EllipsisIcon, PencilIcon, Trash2Icon } from 'lucide-react';
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';

import type { Post } from '@/api/posts';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type PostMenuProps = {
  post: Post;
  buttonRef: Ref<HTMLButtonElement>;
  onEdit: () => void;
  onDelete: () => void;
};

/** The menu "…" of a post, with what the API allows the person to do (DEC-710). */
export function PostMenu({ post, buttonRef, onEdit, onDelete }: PostMenuProps) {
  const { t } = useTranslation();

  if (post.canEdit === false && post.canDelete === false) {
    return null;
  }

  return (
    // Not modal: a modal menu and the dialog it opens would take the focus from each other
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          ref={buttonRef}
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('posts.menu')}
        >
          <EllipsisIcon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {post.canEdit && (
          <DropdownMenuItem onSelect={onEdit}>
            <PencilIcon aria-hidden="true" />
            {t('posts.edit')}
          </DropdownMenuItem>
        )}
        {post.canDelete && (
          <DropdownMenuItem onSelect={onDelete}>
            <Trash2Icon aria-hidden="true" />
            {t('posts.delete')}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
