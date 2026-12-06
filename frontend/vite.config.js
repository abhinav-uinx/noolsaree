import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the React site runs on http://localhost:5173 and sends /api calls
// to the Python backend on port 8000. In production the backend serves frontend/dist.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: false } } },
  build: { outDir: 'dist', assetsDir: 'static', sourcemap: false, chunkSizeWarningLimit: 900 },
});
