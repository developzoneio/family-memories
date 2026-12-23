import { type QueryClient, useQuery } from '@tanstack/react-query';

import { listPhotos } from '@/api/photos';

export const MY_PHOTOS_KEY = ['photos', 'mine'] as const;

const POLL_INTERVAL_MS = 3000;

/** Loads again the photos of the person and the space they take, after they changed. */
export function refreshMyPhotos(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: MY_PHOTOS_KEY });
  void queryClient.invalidateQueries({ queryKey: ['photos', 'storage'] });
}

/** The photos of the person, asked for again while one of them is still being processed. */
export function useMyPhotos() {
  return useQuery({
    queryKey: MY_PHOTOS_KEY,
    queryFn: ({ signal }) => listPhotos(signal),
    refetchInterval: ({ state }) =>
      state.data?.some((photo) => photo.state === 'Processing')
        ? POLL_INTERVAL_MS
        : false,
  });
}
