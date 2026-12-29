import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import hosting from './vercel.json' with { type: 'json' };

const root = resolve(import.meta.dirname, 'web');
// Vercel sends /api/ to the API. Here it goes to the one from `npm run api`, or to the one in API_URL.
const proxy = { '/api': { target: process.env.API_URL ?? 'http://localhost:5104', changeOrigin: true } };

const everyPage = hosting.headers.filter(({ source }) => source === '/(.*)');

export default defineConfig({
  root,
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': resolve(root, 'src') } },
  server: { proxy },
  // The same headers as production, so the browser tests catch anything the content policy blocks.
  preview: {
    proxy,
    headers: Object.fromEntries(everyPage.flatMap(({ headers }) => headers.map((h) => [h.key, h.value]))),
  },
  build: { outDir: resolve(import.meta.dirname, 'dist'), emptyOutDir: true, sourcemap: true },
  test: { environment: 'jsdom', setupFiles: ['src/test-setup.ts'], include: ['src/**/*.test.{ts,tsx}'] },
});
