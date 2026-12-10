import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Local addresses are decided in plan §7: the UI on 5173, the API on 127.0.0.1:5080.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: 'localhost',
    port: 5173,
    // Fail instead of moving to another port, so the documented address stays true (US-001 scenario 1).
    strictPort: true,
    proxy: {
      // Same-origin `/api` calls, as in Azure Static Web Apps; no CORS policy (Frontend Design INT-01).
      '/api': {
        // Only the browser tests override this, to run without a backend (playwright.config.ts).
        target: process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:5080',
        changeOrigin: false,
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
  },
});
