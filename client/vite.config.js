import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: 'localhost', // loopback only
    port: 5173,
    strictPort: true,
    // Same origin as the UI, so the session cookie can stay SameSite=Strict with no CORS.
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 600 },
});
