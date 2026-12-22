import '@testing-library/jest-dom/vitest';

import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';

import '@/i18n';

import { server } from './server';

// The first test of a file loads the whole app (session, page, data). On a busy computer, such as in CI, that can take
// longer than the default second, so a test waits up to three before it fails.
configure({ asyncUtilTimeout: 3000 });

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  server.resetHandlers();
});

afterAll(() => server.close());
