import type { TFunction } from 'i18next';

import { splitDay, splitMonth, weekdayOf } from './timeline-dates';

const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

/** "Tháng 2, 2025", the heading of a month `yyyy-MM`. */
export function describeMonth(t: TFunction, month: string) {
  const { year, month: number } = splitMonth(month);
  return t('timeline.monthHeading', { month: number, year });
}

/** "tháng 2, 2025", for a sentence. */
export function describeMonthInSentence(t: TFunction, month: string) {
  const { year, month: number } = splitMonth(month);
  return t('timeline.monthInSentence', { month: number, year });
}

/** "Thứ Hai, 10 tháng 2", the heading of a day `yyyy-MM-dd`. */
export function describeDay(t: TFunction, date: string) {
  const { month, day } = splitDay(date);
  const weekday = WEEKDAYS[weekdayOf(date)] ?? 'sunday';
  return t('timeline.dayHeading', {
    weekday: t(`timeline.weekdays.${weekday}`),
    day,
    month,
  });
}
