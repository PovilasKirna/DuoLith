import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import hosting from './vercel.json' with { type: 'json' };

const root = resolve(import.meta.dirname, 'web');

export default defineConfig({
  root,
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': resolve(root, 'src') } },
  // The same headers as production, so the browser tests catch anything the content policy blocks.
  preview: { headers: Object.fromEntries(hosting.headers[0]!.headers.map((h) => [h.key, h.value])) },
  build: { outDir: resolve(import.meta.dirname, 'dist'), emptyOutDir: true, sourcemap: true },
  test: { environment: 'jsdom', setupFiles: ['src/test-setup.ts'], include: ['src/**/*.test.{ts,tsx}'] },
});
