import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import hosting from './vercel.json' with { type: 'json' };

const root = resolve(import.meta.dirname, 'app');

/**
 * The first version of the app is a set of classic scripts that share one global scope.
 * This joins the scripts listed in app/index.html into a single ES module, so they can be bundled and hashed
 * as they are. Each script leaves this list when it becomes a real module in src/; the plugin goes with the last one.
 */
function legacyScripts(): Plugin {
  const id = 'virtual:legacy';
  const tag = /<script src="([^"]+\.js)"><\/script>\s*/g;
  const html = resolve(root, 'index.html');
  const files = () => [...readFileSync(html, 'utf8').matchAll(tag)].map((m) => resolve(root, m[1]!));
  return {
    name: 'legacy-scripts',
    resolveId: (source) => (source === id ? '\0' + id : undefined),
    load(source) {
      if (source !== '\0' + id) return;
      return files()
        .map((file) => {
          this.addWatchFile(file);
          return readFileSync(file, 'utf8');
        })
        .join('\n;\n');
    },
    transformIndexHtml: {
      order: 'pre',
      handler: (source) => source.replace(tag, '').replace('</body>', `<script type="module">import '${id}'</script></body>`),
    },
    // Clip files already carry a hash of their contents, so they keep their names.
    generateBundle() {
      for (const name of readdirSync(resolve(root, 'voice')))
        this.emitFile({ type: 'asset', fileName: `voice/${name}`, source: readFileSync(resolve(root, 'voice', name)) });
    },
  };
}

export default defineConfig({
  root,
  plugins: [legacyScripts()],
  // The same headers as production, so the browser tests catch anything the content policy blocks.
  preview: { headers: Object.fromEntries(hosting.headers[0]!.headers.map((h) => [h.key, h.value])) },
  build: { outDir: resolve(import.meta.dirname, 'dist'), emptyOutDir: true, sourcemap: true },
});
