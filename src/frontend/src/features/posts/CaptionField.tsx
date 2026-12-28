import { useTranslation } from 'react-i18next';

import { CountedTextField } from './CountedTextField';

export const MAX_CAPTION_LENGTH = 2000;

const COUNTER_FROM = 1800;

type CaptionFieldProps = {
  value: string;
  onChange: (value: string) => void;
};

/** The caption of a post, with a counter near its limit. */
export function CaptionField({ value, onChange }: CaptionFieldProps) {
  const { t } = useTranslation();

  return (
    <CountedTextField
      label={t('composer.captionLabel')}
      value={value}
      max={MAX_CAPTION_LENGTH}
      counterFrom={COUNTER_FROM}
      rows={3}
      onChange={onChange}
    />
  );
}
