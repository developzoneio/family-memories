import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Local addresses are decided in plan §7: the UI on 5173, the API on 127.0.0.1:5080.
export default defineConfig({
  plugins: [react()],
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
        target: 'http://127.0.0.1:5080',
        changeOrigin: false,
      },
    },
  },
});
