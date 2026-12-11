import { useQuery, useQueryClient } from '@tanstack/react-query';

import { listPeople } from '@/api/people';

const PEOPLE_KEY = ['people'] as const;

export function usePeople() {
  return useQuery({
    queryKey: PEOPLE_KEY,
    queryFn: ({ signal }) => listPeople(signal),
  });
}

/** Loads the list again: after a change, and also after a failed one, which may have happened all the same. */
export function useRefreshPeople() {
  const queryClient = useQueryClient();

  return () => {
    void queryClient.invalidateQueries({ queryKey: PEOPLE_KEY });
  };
}
