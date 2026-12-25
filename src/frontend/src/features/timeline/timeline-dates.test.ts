import { describe, expect, it } from 'vitest';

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
