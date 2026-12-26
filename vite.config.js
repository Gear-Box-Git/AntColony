import { defineConfig } from 'vite';
export default defineConfig({ base: './', server: { hmr: false, host: '127.0.0.1', port: 5173 }, build: { target: 'chrome120', chunkSizeWarningLimit: 3000, assetsInlineLimit: 0 } });
