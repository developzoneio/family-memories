import { createBrowserRouter, Navigate } from 'react-router';

import { AppShell } from '@/components/layout/AppShell';

import { HomePage } from './HomePage';

export const router = createBrowserRouter([
  {
    path: '/',
    element: (
      <AppShell>
        <HomePage />
      </AppShell>
    ),
  },
  // The other sections have no page yet, so every other address leads home.
  { path: '*', element: <Navigate to="/" replace /> },
]);
