const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;
const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 0 for Sunday to 6 for Saturday, of a day `yyyy-MM-dd`; it does not depend on the time zone of the device. */
export function weekdayOf(day: string): number {
  const [, year = '0', month = '1', date = '1'] = DAY_PATTERN.exec(day) ?? [];
  // A day is a day everywhere, so it is worked out in UTC, where no time zone can move it
  const moment = new Date(0);
  moment.setUTCFullYear(Number(year), Number(month) - 1, Number(date));
  return moment.getUTCDay();
}

/** The month `yyyy-MM` if it is one that the API accepts, and otherwise nothing. */
export function parseMonth(value: string | null): string | null {
  const [, year = '0', month = '0'] = MONTH_PATTERN.exec(value ?? '') ?? [];
  const isMonth =
    Number(year) >= 1 && Number(month) >= 1 && Number(month) <= 12;
  return isMonth ? value : null;
}

/** The month `yyyy-MM` that a day `yyyy-MM-dd` is in. */
export function monthOf(day: string): string {
  return day.slice(0, 7);
}

/** The year, and the month from 1 to 12, of a month `yyyy-MM`. */
export function splitMonth(month: string) {
  const [year = '0', number = '0'] = month.split('-');
  return { year: Number(year), month: Number(number) };
}

/** The year, the month from 1 to 12 and the day, of a day `yyyy-MM-dd`. */
export function splitDay(day: string) {
  const [year = '0', month = '0', date = '0'] = day.split('-');
  return { year: Number(year), month: Number(month), day: Number(date) };
}
