import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  // relative Pfade: dist/ läuft in jedem Unterordner des Webspace
  base: './',
  plugins: [svelte()],
  server: { host: '127.0.0.1', port: 8765, strictPort: true },
  // Three.js (≈ 530 KB) wird erst nach dem Start nachgeladen und bremst den ersten Aufbau nicht
  build: { target: 'es2022', chunkSizeWarningLimit: 600 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
