// @vitest-environment node
import { expect, test } from 'vitest';
import { finished } from '@/site/render';

test.each(finished)('$path can be read without a browser or JavaScript', ({ title, description, html }) => {
  expect(html.match(/<h1/g)).toHaveLength(1);
  expect(html).toContain('<main');
  expect(html).toContain('<noscript>');
  expect(title).toContain('Gandrius');
  // Longer ones are cut in the results of a search.
  expect(description.length).toBeLessThanOrEqual(160);
});
