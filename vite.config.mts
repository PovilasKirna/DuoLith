import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { normalizePath, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { finishedPages } from './tools/finished-pages.mts';
import hosting from './vercel.json' with { type: 'json' };

const root = resolve(import.meta.dirname, 'web');
const tests = resolve(import.meta.dirname, 'test/web');
// Vercel sends /api/ to the API. Here it goes to the one from `npm run api`, or to the one in API_URL. Our own has to know
// the address in the browser, because a passkey belongs to it. The recordings come from the store, as on Vercel.
const { API_URL } = process.env;
const recordings = hosting.rewrites.find(({ source }) => source.startsWith('/recordings/'));
if (typeof recordings?.destination !== 'string') throw new Error('No rule for /recordings/ in vercel.json');
const proxy = {
  '/api': { target: API_URL ?? 'http://localhost:5104', changeOrigin: !!API_URL },
  '/recordings/': { target: new URL(recordings.destination).origin, changeOrigin: true },
};

const alias = { '@': resolve(root, 'src'), '@test': tests };
const everyPage = hosting.headers.filter(({ source }) => source === '/(.*)');

/** They're outside `root`, where Vite doesn't look for new files by itself. */
const watchTests: Plugin = {
  name: 'watch-tests',
  configureServer(server) {
    if (process.env.VITEST) server.watcher.add(tests);
  },
};

export default defineConfig({
  root,
  plugins: [react(), tailwindcss(), finishedPages(root, alias), watchTests],
  resolve: { alias },
  server: { proxy },
  // The same headers as production, so the browser tests catch anything the content policy blocks.
  preview: {
    proxy,
    headers: Object.fromEntries(everyPage.flatMap(({ headers }) => headers.map((h) => [h.key, h.value]))),
  },
  build: { outDir: resolve(import.meta.dirname, 'dist'), emptyOutDir: true, sourcemap: true },
  test: {
    environment: 'jsdom',
    dir: tests,
    setupFiles: [resolve(tests, 'helpers/setup.ts')],
    // A test in the wrong folder is noticed while watching too.
    watchTriggerPatterns: [
      {
        pattern: /\.(test|spec)\.\w+$/,
        // For the others, Vitest decides itself. On Windows, its paths have forward slashes too.
        testsToRun: (file) =>
          file.startsWith(normalizePath(resolve(root, 'src/')))
            ? resolve(tests, 'folders.test.ts')
            : undefined,
      },
    ],
  },
});
