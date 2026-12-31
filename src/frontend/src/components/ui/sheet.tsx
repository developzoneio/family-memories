import { XIcon } from 'lucide-react';
import { Dialog as SheetPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';

import { Button } from '@/components/ui/button';
import { useCloseRequest } from '@/lib/use-close-request';
import { cn } from '@/lib/utils';

/** The owner says whether it is open. */
export function Sheet({
  open,
  onOpenChange,
  ...props
}: ComponentProps<typeof SheetPrimitive.Root> & {
  open: boolean;
  onOpenChange: (isOpen: boolean) => void;
}) {
  useCloseRequest(open, () => onOpenChange(false));

  return (
    <SheetPrimitive.Root open={open} onOpenChange={onOpenChange} {...props} />
  );
}
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetTitle = SheetPrimitive.Title;

type SheetContentProps = ComponentProps<typeof SheetPrimitive.Content> & {
  /** Translated name of the close button. */
  closeLabel: string;
};

export function SheetContent({
  className,
  children,
  closeLabel,
  ...props
}: SheetContentProps) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-foreground/50 motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=closed]:fade-out-0 motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0" />
      <SheetPrimitive.Content
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-4/5 max-w-xs flex-col overflow-y-auto border-r bg-card shadow-lg outline-none motion-safe:duration-200 motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=closed]:slide-out-to-left motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:slide-in-from-left',
          className,
        )}
        {...props}
      >
        {children}
        <SheetPrimitive.Close asChild>
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-2 right-2"
            aria-label={closeLabel}
          >
            <XIcon aria-hidden="true" />
          </Button>
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}
