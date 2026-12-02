import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** In development the website runs here and the backend on port 4000. In production the backend serves dist/. */
const backend = process.env.BACKEND_URL || 'http://127.0.0.1:4000';
export default defineConfig({
  plugins: [react()],
  // Keep the browser's own host name: the backend refuses forms sent from other websites.
  server: { proxy: Object.fromEntries(['/api', '/uploads'].map(p => [p, { target: backend, changeOrigin: false }])) },
});
