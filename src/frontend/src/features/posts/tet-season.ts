// Midnight in Vietnam on 2027-01-30, the first moment the banner is shown
const SEASON_START = Date.parse('2027-01-29T17:00:00Z');
// Midnight in Vietnam on 2027-02-21, the first moment it is gone
const SEASON_END = Date.parse('2027-02-20T17:00:00Z');

/** Whether Home shows the Tết 2027 banner; the time zone of the device plays no part. */
export function isTetSeason(now: Date): boolean {
  const time = now.getTime();
  return time >= SEASON_START && time < SEASON_END;
}
