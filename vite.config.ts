import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base: the build works from any folder (GitHub Pages, Hostinger, a sub-path).
export default defineConfig({ base: './', plugins: [react()], build: { assetsInlineLimit: 0 }, server: { proxy: { '/api': { target: 'http://localhost:8787', ws: true } } } });
