import { UserRoundIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

import { getAvatarColors, getInitial } from './avatar-look';

const SIZES = {
  default: 'size-10 text-lg',
  small: 'size-8 text-sm',
};

type AvatarProps = {
  name: string;
  size?: keyof typeof SIZES;
  className?: string;
};

/**
 * The initial of a person on their color. Screen readers do not hear it, so the name must be in the page as well. In a
 * container named `person` that has little room for its size of text, it leaves the room to the name.
 */
export function Avatar({ name, size = 'default', className }: AvatarProps) {
  const initial = getInitial(name);

  return (
    <span
      aria-hidden="true"
      data-slot="avatar"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-pill leading-none font-semibold select-none @max-[13rem]/person:hidden',
        SIZES[size],
        initial === null
          ? 'bg-border text-muted-foreground'
          : getAvatarColors(name),
        className,
      )}
    >
      {initial ?? <UserRoundIcon className="size-1/2" />}
    </span>
  );
}
