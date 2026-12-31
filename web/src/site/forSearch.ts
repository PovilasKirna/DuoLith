import site from '@/content/site.json';
import { pages } from './pages';

/* What search engines and AI assistants read. Only for the build. */

export const SITE = 'https://gandrius.povilaskirna.com';

const links = pages.map(({ path, title, description }) => ({ url: `${SITE}${path}`, title, description }));

// The app's own pages may be read, because each of them says that it wants no place in a list. The API can't say it.
const robots = `User-agent: *
Disallow: /api/

Sitemap: ${SITE}/sitemap.xml
`;

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${links.map(({ url }) => `  <url><loc>${url}</loc></url>`).join('\n')}
</urlset>
`;

/** As https://llmstxt.org describes it. */
const llms = `# Gandrius

> A free website to learn Lithuanian in short lessons, for speakers of English. It explains every ending.

- ${site.levels.length} levels with ${site.topics} topics, ${site.words} words and ${site.phrases} phrases, from the first words up.
- Every line can be heard. The recordings are made with ${site.voices} computer voices.
- After an answer about an ending, it says why the word ends that way.
- Words come back for review, after a longer time each time people know them.
- It works in the browser of a phone or a computer. No account is needed. With one, progress is on every device.
- The code is public: https://github.com/povilaskirna/gandrius

## Pages

${links.map(({ url, title, description }) => `- [${title}](${url}): ${description}`).join('\n')}
`;

export const filesForSearch = { 'robots.txt': robots, 'sitemap.xml': sitemap, 'llms.txt': llms };
