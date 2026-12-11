import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/** Says what went wrong; a screen reader reads it at once. */
export function ErrorMessage({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p
      role="alert"
      className={cn('font-medium text-destructive', className)}
      {...props}
    />
  );
}
