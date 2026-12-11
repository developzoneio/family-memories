import { Navigate, type RouteObject } from 'react-router';

import { AdminRoute } from './AdminRoute';
import { HomeRoute } from './HomeRoute';
import { SessionGate } from './SessionGate';

export const routes: RouteObject[] = [
  {
    element: <SessionGate />,
    children: [
      { path: '/', element: <HomeRoute /> },
      { path: '/admin', element: <AdminRoute /> },
      // The other sections have no page yet, so every other address leads home.
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
