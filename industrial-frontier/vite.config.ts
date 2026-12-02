import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 2000, rollupOptions: { output: { manualChunks: { three: ['three'] } } } },
  worker: { format: 'es' }
});
