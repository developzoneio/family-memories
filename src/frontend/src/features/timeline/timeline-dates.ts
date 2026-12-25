/** 0 for Sunday to 6 for Saturday, of a day `yyyy-MM-dd`; it does not depend on the time zone of the device. */
export function weekdayOf(day: string): number {
  void day;
  return -1;
}

/** The month `yyyy-MM` if it is one that the API accepts, and otherwise nothing. */
export function parseMonth(value: string | null): string | null {
  void value;
  return null;
}
