import type { Photo } from '@/api/photos';
import type { Post } from '@/api/posts';
import { compareInTimeline } from '@/features/posts';

import { monthOf } from './timeline-dates';

/** A photo on the timeline, with the post it is in and its place among the photos of its day, from 1. */
export type TimelinePhoto = { photo: Photo; post: Post; position: number };

/** All photos of one day, in the order of the posts, and each post in its own order. */
export type DayGroup = { date: string; photos: TimelinePhoto[] };

export type Row =
  | { kind: 'month'; key: string; month: string }
  | { kind: 'day'; key: string; date: string }
  | {
      kind: 'tiles';
      key: string;
      date: string;
      tiles: TimelinePhoto[];
      /** The photos of the whole day, for a screen reader. */
      total: number;
    };

/**
 * Each post once, by its date and then its ID, newest first. A post can be in two parts of the list when its date
 * changed between them (R-706), and then the part that came later is the one that is right.
 */
export function arrangePosts(posts: Post[]): Post[] {
  const latest = new Map<string, Post>();
  for (const post of posts) {
    latest.set(post.id, post);
  }

  return [...latest.values()].sort(compareInTimeline);
}

/** The photos of posts that are in order, grouped by the day of the post. */
export function groupByDay(posts: Post[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const post of posts) {
    let group = groups.at(-1);
    if (group?.date !== post.date) {
      group = { date: post.date, photos: [] };
      groups.push(group);
    }

    for (const photo of post.photos) {
      group.photos.push({ photo, post, position: group.photos.length + 1 });
    }
  }

  return groups.filter(({ photos }) => photos.length > 0);
}

/** A heading for each month and day, and the tiles of each day in rows of `columns`. */
export function buildRows(groups: DayGroup[], columns: number): Row[] {
  const rows: Row[] = [];
  let month = '';
  for (const { date, photos } of groups) {
    if (monthOf(date) !== month) {
      month = monthOf(date);
      rows.push({ kind: 'month', key: `m:${month}`, month });
    }

    rows.push({ kind: 'day', key: `d:${date}`, date });
    for (let start = 0; start < photos.length; start += columns) {
      rows.push({
        kind: 'tiles',
        key: `t:${date}:${start}`,
        date,
        tiles: photos.slice(start, start + columns),
        total: photos.length,
      });
    }
  }

  return rows;
}
