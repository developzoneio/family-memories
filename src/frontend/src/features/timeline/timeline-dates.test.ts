import { afterEach, describe, expect, it } from 'vitest';

import { parseMonth, weekdayOf } from './timeline-dates';

describe('the weekday of a day', () => {
  it.each([
    ['2025-02-09', 0],
    ['2025-02-10', 1],
    ['2025-02-15', 6],
    ['2025-01-01', 3],
    ['2024-02-29', 4],
    ['2024-12-31', 2],
    ['2026-12-25', 5],
  ])('is the same everywhere for %s: %i', (day, weekday) => {
    expect(weekdayOf(day)).toBe(weekday);
  });
});

describe('the weekday of a day on a device in any time zone', () => {
  const zone = process.env.TZ;

  afterEach(() => {
    process.env.TZ = zone;
  });

  it.each([
    ['Etc/GMT-14', -840],
    ['Etc/GMT+12', 720],
    ['America/Los_Angeles', 480],
    ['Asia/Ho_Chi_Minh', -420],
  ])('does not move the day in %s', (name, offset) => {
    process.env.TZ = name;
    // The device really is in that zone, whose midnight a wrong calculation would move to another day
    expect(new Date(2025, 1, 10).getTimezoneOffset()).toBe(offset);
    expect(weekdayOf('2025-02-10')).toBe(1);
    expect(weekdayOf('2025-02-09')).toBe(0);
    expect(weekdayOf('2025-02-15')).toBe(6);
  });
});

describe('the month of the address', () => {
  it.each(['2025-02', '2025-12', '0001-01', '9999-12'])(
    'accepts %s',
    (month) => {
      expect(parseMonth(month)).toBe(month);
    },
  );

  it.each([
    null,
    '',
    '2025-2',
    '2025-13',
    '2025-00',
    '0000-01',
    '2025-02-10',
    ' 2025-02',
    '2025-02 ',
    '+025-02',
    '2025/02',
    'tháng 2',
  ])('refuses %j', (value) => {
    expect(parseMonth(value)).toBeNull();
  });
});
