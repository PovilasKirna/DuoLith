// @vitest-environment node
import { expect, test } from 'vitest';
import { SITE } from '@/site/forSearch';
import hosting from '../../../vercel.json' with { type: 'json' };

/** Where a path at the old address leads, or null when it's answered there. */
function leadsTo(path: string) {
  const rule = hosting.redirects.find(({ has }) => has[0]?.value.includes('povilaskirna'));
  const found = new RegExp(`^${rule?.source.replace(/:\w+(?=\()/, '')}$`).exec(path);
  return found && rule ? rule.destination.replace(':path*', found[1] ?? '') : null;
}

test.each(['/', '/practise', '/guides/cases', '/emails/off/key/streak'])(
  'the page %s moved along',
  (path) => {
    expect(leadsTo(path)).toBe(SITE + path);
  },
);

// Mail services don't follow a redirect, and the content policy keeps an open lesson from doing so.
test.each([
  '/api/emails/off/key/streak',
  '/email/stork.png',
  '/assets/app.js',
  '/voice/a.mp3',
  '/recordings/a.mp3',
])('the old address still answers %s', (path) => {
  expect(leadsTo(path)).toBeNull();
});
