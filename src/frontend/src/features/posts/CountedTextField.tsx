import { type Ref, useId } from 'react';
import { useTranslation } from 'react-i18next';

import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

type CountedTextFieldProps = {
  label: string;
  value: string;
  max: number;
  /** The counter appears from this many characters (plan §7). */
  counterFrom: number;
  rows: number;
  isReadOnly?: boolean;
  fieldRef?: Ref<HTMLTextAreaElement>;
  onChange: (value: string) => void;
};

/** A field for a longer text, with a counter near its limit. */
export function CountedTextField({
  label,
  value,
  max,
  counterFrom,
  rows,
  isReadOnly = false,
  fieldRef,
  onChange,
}: CountedTextFieldProps) {
  const { t } = useTranslation();
  const id = useId();

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        ref={fieldRef}
        id={id}
        value={value}
        rows={rows}
        readOnly={isReadOnly}
        onChange={(event) => onChange(event.target.value)}
      />
      {value.length >= counterFrom && (
        <p
          aria-live="polite"
          className={
            value.length > max
              ? 'text-sm font-medium text-destructive'
              : 'text-sm text-muted-foreground'
          }
        >
          {t('composer.counter', { count: value.length, max })}
        </p>
      )}
    </div>
  );
}
