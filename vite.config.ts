import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `vite build` makes the studio (dist/). `vite build --mode viewer` makes the view-only player for share links (dist-viewer/).
export default defineConfig(({ mode }) => mode === 'viewer'
  ? { plugins: [react()], base: './', root: 'viewer', publicDir: false, build: { outDir: '../dist-viewer', emptyOutDir: true, chunkSizeWarningLimit: 1200 } }
  : { plugins: [react()], base: './', build: { chunkSizeWarningLimit: 1200 } });
