// @vitest-environment node
import { expect, test } from 'vitest';
import { guides } from '@/site/guides';
import { pages } from '@/site/pages';
import hosting from '../../../vercel.json' with { type: 'json' };

// The preview server finds them by itself, so without this only production would show the empty app.
test('Vercel gives every guide its finished page', () => {
  const names = /^\/guides\/:name\((.+)\)$/;
  const rule = hosting.services.web.rewrites.map(({ source }) => names.exec(source)?.[1]).find(Boolean);
  expect(rule?.split('|').map((name) => `/guides/${name}`)).toEqual(guides.map(({ path }) => path));
  const paths = pages.map(({ path }) => path);
  for (const { path } of guides) expect(paths).toContain(path);
});
