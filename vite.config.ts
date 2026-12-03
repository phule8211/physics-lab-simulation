import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 3000,
    open: true,
  },
  worker: {
    format: 'es',
  },
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('lucide-react')) {
              return 'icons';
            }
            if (id.includes('@react-three') || id.includes('postprocessing') || id.includes('three-stdlib')) {
              return 'r3f-ecosystem';
            }
            if (id.includes(`${'/'}three${'/'}`) || id.includes(`${'\\'}three${'\\'}`)) {
              return 'three-core';
            }
            if (id.includes('react-dom') || id.includes(`${'/'}react${'/'}`) || id.includes(`${'\\'}react${'\\'}`) || id.includes('scheduler') || id.includes('zustand')) {
              return 'react-vendor';
            }
          }
        },
      },
    },
  },
});
