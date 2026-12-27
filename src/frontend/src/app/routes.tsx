import { Navigate, type RouteObject } from 'react-router';

import { AdminRoute } from './AdminRoute';
import { HomeRoute } from './HomeRoute';
import { MyPhotosRoute } from './MyPhotosRoute';
import { PostRoute } from './PostRoute';
import { SessionGate } from './SessionGate';
import { TimelineRoute } from './TimelineRoute';

export const routes: RouteObject[] = [
  {
    element: <SessionGate />,
    children: [
      { path: '/', element: <HomeRoute /> },
      { path: '/my-photos', element: <MyPhotosRoute /> },
      { path: '/posts/:id', element: <PostRoute /> },
      { path: '/timeline', element: <TimelineRoute /> },
      { path: '/admin', element: <AdminRoute /> },
      // The other sections have no page yet, so every other address leads home.
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
