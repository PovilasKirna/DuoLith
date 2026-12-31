// @vitest-environment node
import { expect, test } from 'vitest';
import { filesForSearch, SITE } from '@/site/forSearch';
import { pages } from '@/site/pages';

test.each(pages)('a search and an assistant can find $path', ({ path }) => {
  expect(filesForSearch['sitemap.xml']).toContain(`<loc>${SITE}${path}</loc>`);
  expect(filesForSearch['llms.txt']).toContain(`(${SITE}${path})`);
});

test('the finished pages may be read, and robots.txt says where the list is', () => {
  const lines = filesForSearch['robots.txt'].split('\n');
  expect(lines).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  const closed = lines.filter((line) => line.startsWith('Disallow: ')).map((line) => line.slice(10));
  expect(pages.filter(({ path }) => closed.some((start) => path.startsWith(start)))).toEqual([]);
});
