// Vietnam has no summer time, so its time is a fixed UTC+7 (DEC-708).
const VIETNAM_OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 24 * 3_600_000;

export type PostTime = {
  kind: 'today' | 'yesterday' | 'earlier';
  /** Such as `20:14`. */
  time: string;
  /** Such as `05/12/2026`. */
  date: string;
};

/** When a post was made, in Vietnam, as the card says it: "Hôm qua lúc 20:14". */
export function describePostTime(
  createdAt: string,
  now = new Date(),
): PostTime {
  const moment = new Date(createdAt);
  const day = vietnamDay(moment);
  const time = new Date(moment.getTime() + VIETNAM_OFFSET_MS)
    .toISOString()
    .slice(11, 16);

  let kind: PostTime['kind'] = 'earlier';
  if (day === vietnamDay(now)) {
    kind = 'today';
  } else if (day === vietnamDay(new Date(now.getTime() - DAY_MS))) {
    kind = 'yesterday';
  }

  return { kind, time, date: formatDay(day) };
}

/** Whether the post's date is another day than the day it was posted, so the card shows it. */
export function isAnotherDay(date: string, createdAt: string): boolean {
  return date !== vietnamDay(new Date(createdAt));
}

/** Writes a day `yyyy-MM-dd` the Vietnamese way, `dd/MM/yyyy`. */
export function formatDay(day: string): string {
  const [year, month, date] = day.split('-');
  return `${date}/${month}/${year}`;
}

/** Today in Vietnam, `yyyy-MM-dd`: the latest date a post can have (plan §4). */
export function vietnamToday(): string {
  return vietnamDay(new Date());
}

function vietnamDay(moment: Date): string {
  return new Date(moment.getTime() + VIETNAM_OFFSET_MS)
    .toISOString()
    .slice(0, 10);
}
