import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/sagar-api': {
        target: 'https://api.sagartracker.xyz',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/sagar-api/, '/api'),
        headers: {
          Origin: 'https://www.sagartracker.xyz',
          Referer: 'https://www.sagartracker.xyz/',
        },
      },
      '/sagar-auth': {
        target: 'https://www.sagartracker.xyz',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/sagar-auth/, '/api/auth'),
        headers: {
          Origin: 'https://www.sagartracker.xyz',
          Referer: 'https://www.sagartracker.xyz/',
        },
      },
    },
  },
});
