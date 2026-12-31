import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { type Alias, type Plugin, runnerImport } from 'vite';

/* Writes some pages as finished HTML while the site is built, so that a search can read them and they show at once.
   docs/adr/0023 says why. All other addresses get app.html, which is empty until the app has loaded. */

type Finished = typeof import('../web/src/site/render');

const EMPTY = '<div id="root"></div>';

const escaped = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

/** Fails the build when the page has changed so that there is nothing to replace. */
function replace(page: string, what: string | RegExp, by: string) {
  if (page.search(what) < 0) throw new Error(`index.html has no ${what}`);
  return page.replace(what, () => by);
}

export function finishedPages(root: string, alias: Alias[] | Record<string, string>): Plugin {
  return {
    name: 'finished-pages',
    enforce: 'post',
    async generateBundle(_, bundle) {
      const template = bundle['index.html'];
      if (template?.type !== 'asset') throw new Error('The build made no index.html');
      const empty = String(template.source);
      const { module } = await runnerImport<Finished>('/src/site/render.tsx', { root, resolve: { alias } });
      const { finished, filesForSearch, SITE } = module;
      for (const [fileName, source] of Object.entries(filesForSearch))
        this.emitFile({ type: 'asset', fileName, source });
      for (const { path, title, description, html } of finished) {
        const about = `<title>${escaped(title)}</title>\n    <link rel="canonical" href="${SITE}${path}" />`;
        let page = replace(empty, /<title>.*<\/title>/, about);
        page = replace(page, /(?<=<meta name="description" content=").*?(?=")/, escaped(description));
        const shared = { title, description, url: `${SITE}${path}` };
        for (const [name, text] of Object.entries(shared))
          page = replace(
            page,
            new RegExp(`(?<=<meta property="og:${name}" content=").*?(?=")`),
            escaped(text),
          );
        page = replace(page, EMPTY, `<div id="root">${html}</div>`);
        if (path === '/') template.source = page;
        else this.emitFile({ type: 'asset', fileName: `${path.slice(1)}.html`, source: page });
      }
      // Named here, the app loads together with the small script that asks for it, not after it.
      const app = Object.values(bundle).find((file) => file.type === 'chunk' && file.name === 'showApp');
      if (app?.type !== 'chunk') throw new Error('The build made no showApp');
      const early = [app.fileName, ...app.imports]
        .map((file) => `<link rel="modulepreload" crossorigin href="/${file}" />\n    `)
        .join('');
      const shell = replace(
        empty,
        '<title>',
        `<meta name="robots" content="noindex" />\n    ${early}<title>`,
      );
      this.emitFile({ type: 'asset', fileName: 'app.html', source: shell });
    },
    // As vercel.json does it.
    configurePreviewServer({ middlewares, config }) {
      middlewares.use((request, _, next) => {
        const { pathname, search } = new URL(request.url ?? '/', 'http://localhost');
        const isPage = pathname !== '/' && !/^\/(api|recordings)\/|\.\w+$/.test(pathname);
        const isFinished = existsSync(resolve(config.root, config.build.outDir, `.${pathname}.html`));
        if (isPage) request.url = `${isFinished ? pathname : '/app'}.html${search}`;
        next();
      });
    },
  };
}
