import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export const MAX_CAPTION_LENGTH = 2000;

// The counter appears when the caption comes near its limit (plan §7)
const COUNTER_FROM = 1800;

type CaptionFieldProps = {
  value: string;
  onChange: (value: string) => void;
};

/** The caption of a post, with a counter near its limit. */
export function CaptionField({ value, onChange }: CaptionFieldProps) {
  const { t } = useTranslation();
  const id = useId();

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{t('composer.captionLabel')}</Label>
      <Textarea
        id={id}
        value={value}
        rows={3}
        onChange={(event) => onChange(event.target.value)}
      />
      {value.length >= COUNTER_FROM && (
        <p
          aria-live="polite"
          className={
            value.length > MAX_CAPTION_LENGTH
              ? 'text-sm font-medium text-destructive'
              : 'text-sm text-muted-foreground'
          }
        >
          {t('composer.counter', {
            count: value.length,
            max: MAX_CAPTION_LENGTH,
          })}
        </p>
      )}
    </div>
  );
}
