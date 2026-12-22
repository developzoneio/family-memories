import { lazy, Suspense } from 'react';

import type { PhotoViewerProps } from './viewer-photo';

// The viewer and its library are loaded the first time a photo is opened, not with the page (plan §7).
const Viewer = lazy(() => import('./PhotoViewer'));

export function PhotoViewer(props: PhotoViewerProps) {
  return (
    <Suspense fallback={null}>
      <Viewer {...props} />
    </Suspense>
  );
}
