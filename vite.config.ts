import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  // relative Pfade: dist/ läuft in jedem Unterordner des Webspace
  base: './',
  plugins: [svelte()],
  server: { host: '127.0.0.1', port: 8765, strictPort: true },
  build: { target: 'es2022' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
