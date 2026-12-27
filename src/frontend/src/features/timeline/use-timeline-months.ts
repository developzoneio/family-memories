import { useQuery } from '@tanstack/react-query';

import { listTimelineMonths } from '@/api/timeline';
import { TIMELINE_MONTHS_KEY } from '@/features/posts';

/** The months that have photos. Asked for again each time the dialog opens, because posts come and go. */
export function useTimelineMonths() {
  return useQuery({
    queryKey: TIMELINE_MONTHS_KEY,
    queryFn: ({ signal }) => listTimelineMonths(signal),
  });
}
