import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // don't inherit the parent repo's postcss/tailwind config
  css: { postcss: {} },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
  },
});
