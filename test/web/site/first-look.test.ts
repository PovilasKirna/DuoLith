import { readFileSync } from 'node:fs';
import { blankProgress } from '@test/helpers/fakes';
import { beforeEach, expect, test } from 'vitest';
import { FIRST_VERSION_KEY, PROGRESS_KEY } from '@/engine/progress-store';

const script = readFileSync('web/public/first-look.js', 'utf8');

function wantsApp(address: string) {
  delete document.documentElement.dataset.app;
  history.replaceState(null, '', address);
  // biome-ignore lint/security/noGlobalEval: as the browser runs it
  window.eval(script);
  return 'app' in document.documentElement.dataset;
}

const save = (progress: object) =>
  localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...blankProgress, ...progress }));

beforeEach(() => localStorage.clear());

test('someone new sees the front page', () => {
  expect(wantsApp('/')).toBe(false);
  save({});
  expect(wantsApp('/')).toBe(false);
  localStorage.setItem(PROGRESS_KEY, 'broken');
  expect(wantsApp('/')).toBe(false);
});

test.each([
  ['a start', { start: { reason: 'work', level: 1 } }],
  ['a lesson', { lessonsDone: { 'raides-1': 1 } }],
  ['a part of a step', { partsDone: { 'raides-1': 1 } }],
])('a learner with %s gets the app', (_, progress) => {
  save(progress);
  expect(wantsApp('/')).toBe(true);
  // The guides are for everyone, and so is the page with all of them.
  expect(wantsApp('/guides/cases')).toBe(false);
  expect(wantsApp('/guides')).toBe(false);
});

test('so does a learner of the first version, whatever was saved since', () => {
  localStorage.setItem(FIRST_VERSION_KEY, '{}');
  expect(wantsApp('/')).toBe(true);
  localStorage.setItem(PROGRESS_KEY, 'broken');
  expect(wantsApp('/')).toBe(true);
});

test.each(['/?sign-in=failed', '/?email=StreakEnds&link=button', '/#level-3', '/#klase-3'])(
  'the app reads %s',
  (address) => expect(wantsApp(address)).toBe(true),
);
