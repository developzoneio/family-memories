import { z } from '@/lib/zod';

import { httpGet, readJson } from './http-client';
import { type PostPage, postPageSchema } from './posts';

const months = z.object({ months: z.array(z.string().regex(/^\d{4}-\d{2}$/)) });

/**
 * Twenty posts by their date, newest first (DEC-706). `month` is a month `yyyy-MM` to start at, with its last day and
 * going back; `after` is the `next` of the part before.
 */
export async function listTimeline(
  month: string | null,
  after: string | null,
  signal: AbortSignal,
): Promise<PostPage> {
  const query = new URLSearchParams();
  if (month !== null) {
    query.set('month', month);
  }
  if (after !== null) {
    query.set('after', after);
  }

  const text = query.size === 0 ? '' : `?${query.toString()}`;
  return readJson(
    await httpGet(`/api/timeline${text}`, signal),
    postPageSchema,
  );
}

/** The months that have photos, newest first, as `yyyy-MM`. */
export async function listTimelineMonths(
  signal: AbortSignal,
): Promise<string[]> {
  const answer = await readJson(
    await httpGet('/api/timeline/months', signal),
    months,
  );
  return answer.months;
}
