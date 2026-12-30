import { afterEach, describe, expect, it, vi } from 'vitest';

import { isTetSeason } from './tet-season';

const MOMENTS: [string, boolean][] = [
  ['2027-01-29T16:59:59.999Z', false],
  ['2027-01-29T17:00:00.000Z', true],
  ['2027-02-20T16:59:59.999Z', true],
  ['2027-02-20T17:00:00.000Z', false],
];

describe('the Tết season', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(MOMENTS)('at %s is %s', (moment, isInSeason) => {
    expect(isTetSeason(new Date(moment))).toBe(isInSeason);
  });

  // The offsets are in minutes behind UTC, as getTimezoneOffset gives them
  describe.each([
    ['America/Los_Angeles', 480],
    ['Pacific/Kiritimati', -840],
  ])('on a device in %s', (zone, offset) => {
    it.each(MOMENTS)('at %s is %s', (moment, isInSeason) => {
      vi.stubEnv('TZ', zone);
      const now = new Date(moment);
      // Proof that the device really is in that zone
      expect(now.getTimezoneOffset()).toBe(offset);

      expect(isTetSeason(now)).toBe(isInSeason);
    });
  });
});
