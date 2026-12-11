import { DEFAULT_LOCALE } from '@/i18n';

const timeFormat = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/** Writes a time of the API the Vietnamese way, such as `20:14 05/12/2026`, in the time zone of the device. */
export function formatTime(time: string): string {
  return timeFormat.format(new Date(time));
}
