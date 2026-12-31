import { DropdownMenu as DropdownMenuPrimitive } from 'radix-ui';
import { type ComponentProps, useState } from 'react';

import { useCloseRequest } from '@/lib/use-close-request';
import { cn } from '@/lib/utils';

/** It keeps by itself whether it is open. */
export function DropdownMenu(
  props: Omit<
    ComponentProps<typeof DropdownMenuPrimitive.Root>,
    'open' | 'onOpenChange'
  >,
) {
  const [isOpen, setIsOpen] = useState(false);
  useCloseRequest(isOpen, () => setIsOpen(false));

  return (
    <DropdownMenuPrimitive.Root
      open={isOpen}
      onOpenChange={setIsOpen}
      {...props}
    />
  );
}
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

export function DropdownMenuContent({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Content>) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        sideOffset={4}
        className={cn(
          'z-50 min-w-40 rounded-control border bg-card p-1 shadow-lg',
          className,
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

export function DropdownMenuItem({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Item>) {
  return (
    <DropdownMenuPrimitive.Item
      className={cn(
        // At least 44 px high, as buttons are (VIS-11)
        'flex min-h-11 cursor-pointer items-center gap-2 rounded-control px-3 outline-none select-none data-highlighted:bg-muted [&_svg]:size-5 [&_svg]:shrink-0',
        className,
      )}
      {...props}
    />
  );
}
