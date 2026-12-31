// @vitest-environment node
import { expect, test } from 'vitest';
import { normalise, plain } from '@/engine/text';
import { siteCourse, siteRecordings } from '@/site/lines';
import { finished } from '@/site/render';
import hosting from '../../../vercel.json' with { type: 'json' };

test.each(finished)('$path can be read without a browser or JavaScript', ({ title, description, html }) => {
  expect(html.match(/<h1/g)).toHaveLength(1);
  expect(html).toContain('<main');
  expect(title).toContain('Gandrius');
  // Longer ones are cut in the results of a search.
  expect(description.length).toBeLessThanOrEqual(160);
});

test('without JavaScript, the front page says why its exercise does nothing', () => {
  expect(finished.find(({ path }) => path === '/')?.html).toContain('<noscript>');
});

test.each(finished)('Vercel answers $path with its own file', ({ path }) => {
  const rules = hosting.services.web.rewrites.map(({ source, destination }) => ({
    // The only two patterns that vercel.json uses here: a group, and a name before one.
    found: new RegExp(`^${source.replace(/:\w+(?=\()/g, '')}$`).exec(path),
    destination,
  }));
  const rule = rules.find(({ found }) => found);
  const file = rule?.destination.replace(':name', rule.found?.[1] ?? '');
  expect(file).toBe(path === '/' ? '/index.html' : `${path}.html`);
});

test('every line on these pages has a recording', () => {
  const texts = siteCourse.items.filter(({ kind }) => kind !== 'word').map(({ lt }) => normalise(plain(lt)));
  expect(texts.filter((text) => !siteRecordings.has(text))).toEqual([]);
});
