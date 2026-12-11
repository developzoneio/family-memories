import { CopyIcon } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

type LinkDialogProps = {
  name: string;
  code: string;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
};

/** Shows a new link, for the only time (FR-403). */
export function LinkDialog({
  name,
  code,
  onClose,
  onCloseAutoFocus,
}: LinkDialogProps) {
  const { t } = useTranslation();
  const id = useId();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  const [result, setResult] = useState<'copied' | 'copyFailed' | null>(null);
  // The API returns only the code, because it does not know its own address
  const link = `${window.location.origin}/#${code}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setResult('copied');
    } catch {
      // Some browsers refuse, and some have no clipboard at all
      setResult('copyFailed');
      fieldRef.current?.focus();
      fieldRef.current?.select();
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        closeLabel={t('people.close')}
        // A tap beside the dialog must not lose the link, which cannot be shown again
        onInteractOutside={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          copyRef.current?.focus();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogTitle>{t('link.title', { name })}</DialogTitle>
        <DialogDescription>{t('link.warning', { name })}</DialogDescription>
        <div className="space-y-1.5">
          <Label htmlFor={id}>{t('link.label')}</Label>
          <Textarea
            ref={fieldRef}
            id={id}
            readOnly
            rows={2}
            autoComplete="off"
            spellCheck={false}
            className="resize-none break-all"
            value={link}
            onFocus={(event) => event.currentTarget.select()}
          />
        </div>
        <p role="status" className="font-medium empty:hidden">
          {result !== null && t(`link.${result}`)}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('link.done')}
          </Button>
          <Button ref={copyRef} type="button" onClick={() => void copy()}>
            <CopyIcon aria-hidden="true" />
            {t('link.copy')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
