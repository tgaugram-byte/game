import { defineConfig } from 'vite';

// base './' so the build runs from any sub-path (GitHub Pages: /game/).
export default defineConfig({
    base: './',
    build: {
        target: 'es2022',
        chunkSizeWarningLimit: 4000,
        rollupOptions: {
            output: {
                manualChunks: (id: string) => (id.includes('node_modules') ? 'vendor' : undefined)
            }
        }
    },
    server: { host: true }
});
