import { readFileSync } from 'node:fs';
import { fakeSound } from '@test/helpers/fakes';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { progressServer } from '@/api/progress';
import { createSound } from '@/audio/sound';
import type { Snapshot } from '@/engine/progress-sent';
import { finished } from '@/site/render';
import { showPage } from '@/site/showPage';

const showApp = vi.hoisted(() => vi.fn());
vi.mock('@/showApp', () => ({ showApp }));
// jsdom has no sound.
vi.mock('@/audio/sound', () => ({ createSound: vi.fn(() => ({ ...fakeSound(), close: vi.fn() })) }));
vi.mock('@/api/progress', () => ({ progressServer: { read: vi.fn() } }));

const nobody = {
  learner: crypto.randomUUID(),
  revision: 0,
  hearts: 5,
  nextHeartAt: null,
  lessonsDone: {},
  partsDone: {},
  goldAt: {},
  xpByDay: {},
  items: {},
  settings: { dailyGoal: 20, soundEffects: true, haptics: true, start: null },
} satisfies Snapshot;

async function open(path = '/', beforeItWorks = () => {}) {
  history.replaceState(null, '', path);
  const root = document.createElement('div');
  root.innerHTML = finished.find((page) => page.path === location.pathname)?.html ?? '';
  document.body.replaceChildren(root);
  beforeItWorks();
  await act(async () => void showPage(root)); // It waits for React, and React waits for the end of this.
  return root;
}

beforeEach(() => {
  delete window.lastPressed;
  showApp.mockReset();
  vi.stubGlobal('navigator', {
    ...navigator,
    userAgent: '',
    locks: { request: (_: string, work: () => unknown) => work() },
  });
});
afterEach(() => vi.unstubAllGlobals());

test.each(finished)('$path as the build wrote it is what the browser takes over', async ({ path }) => {
  const problems = vi.spyOn(console, 'error');
  vi.mocked(progressServer.read).mockResolvedValue(null);
  await open(path);
  expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  expect(problems).not.toHaveBeenCalled();
  expect(showApp).not.toHaveBeenCalled();
});

test('an answer that was pressed before the page could take it isn’t lost', async () => {
  vi.mocked(progressServer.read).mockResolvedValue(null);
  // biome-ignore lint/security/noGlobalEval: as the browser runs it
  window.eval(readFileSync('web/public/first-look.js', 'utf8'));
  await open('/', () => {
    screen.getByRole('button', { name: 'aus' }).click();
    document.body.click();
  });
  expect(await screen.findByText('Yes!')).toBeInTheDocument();
});

test('a search that was typed before the page could do it isn’t lost', async () => {
  await open('/guides', () => {
    screen.getByRole<HTMLInputElement>('searchbox').value = 'aciu';
  });
  expect(screen.getByRole('status')).toHaveTextContent('1 guide about “aciu”');
});

test('an iPhone takes the page over too, although its buttons get a hidden switch', async () => {
  const problems = vi.fn();
  window.addEventListener('error', problems);
  vi.stubGlobal('navigator', { ...navigator, userAgent: 'iPhone' });
  Object.defineProperty(HTMLInputElement.prototype, 'switch', { value: false, configurable: true });
  vi.mocked(progressServer.read).mockResolvedValue(null);
  await open();
  expect(document.querySelector('[switch]')).toBeInTheDocument();
  expect(problems).not.toHaveBeenCalled();
  window.removeEventListener('error', problems);
  Reflect.deleteProperty(HTMLInputElement.prototype, 'switch');
});

test.each([
  ['a start', { settings: { ...nobody.settings, start: { reason: 'work', level: 1 } } }],
  ['a lesson', { lessonsDone: { 'raides-1': 1 } }],
  ['a part of a step', { partsDone: { 'raides-1': 1 } }],
])('a learner whom only the server remembers, with %s, gets the app', async (_, progress) => {
  vi.mocked(progressServer.read).mockResolvedValue({ ...nobody, ...progress } as Snapshot);
  const root = await open();
  await waitFor(() => expect(showApp).toHaveBeenCalledWith(root));
  // Otherwise a recording goes on over the app, and each tap also reaches the page that is gone.
  expect(vi.mocked(createSound).mock.results.at(-1)?.value.close).toHaveBeenCalledOnce();
  expect(root).toBeEmptyDOMElement();
});

test('a learner who follows the link to the guides sees them', async () => {
  vi.mocked(progressServer.read).mockResolvedValue({ ...nobody, lessonsDone: { 'raides-1': 1 } });
  await open('/guides');
  expect(screen.getByRole('heading', { name: 'Guides to Lithuanian' })).toBeInTheDocument();
  expect(showApp).not.toHaveBeenCalled();
});

test('the page stays when the server knows nothing yet, or doesn’t answer', async () => {
  vi.mocked(progressServer.read).mockResolvedValueOnce(nobody).mockRejectedValueOnce(new Error('offline'));
  await open();
  await open();
  expect(screen.getByRole('link', { name: 'Start from zero' })).toBeInTheDocument();
  expect(showApp).not.toHaveBeenCalled();
});
