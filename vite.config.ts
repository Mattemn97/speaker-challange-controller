import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// base relativa: lo stesso build funziona su GitHub Pages (/speaker-challange-controller/)
// e dentro l'app desktop (protocollo app://)
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        regia: resolve(__dirname, 'index.html'),
        display: resolve(__dirname, 'display.html'),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
