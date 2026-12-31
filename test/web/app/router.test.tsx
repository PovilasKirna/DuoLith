import { course, load } from '@test/helpers/engine';
import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import type { Account } from '@/app/services';
import { LESSON_KEY } from '@/player/savedLesson';

const ONA = '01a2c310-fc40-7a0b-a501-315501960732';
const ACCOUNT: Account = {
  learner: ONA,
  waysToSignIn: [{ way: 'email', address: 'ona@example.com' }],
  hasJustSignedIn: true,
  isOfferDue: false,
  hasTwoSteps: false,
  hasRole: false,
  needsSecondStep: false,
  offered: ['email'],
};

test.each(['/#level-3', '/#klase-3'])('the old link %s opens level 3', async (link) => {
  const { path } = await renderAt(link);
  await waitFor(() => expect(path()).toBe('/learn/3'));
  expect(await screen.findByRole('heading', { level: 1, name: /^Level 3: / })).toBeInTheDocument();
});

test('a new learner answers the first questions and starts the first lesson', async () => {
  const { path, progress } = await renderAt('/welcome');
  await userEvent.click(await screen.findByRole('button', { name: /work/i }));
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await userEvent.click(screen.getByRole('button', { name: /Serious/ }));
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await waitFor(() => expect(path()).toBe('/lesson/raides-1'));
  expect(progress().progress).toMatchObject({ dailyGoal: 30, start: { reason: 'work', level: 1 } });
});

test('someone who knows some Lithuanian can take the placement test', async () => {
  const { path } = await renderAt('/welcome?knows=some');
  await userEvent.click(await screen.findByRole('button', { name: /work/i }));
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await userEvent.click(screen.getByRole('button', { name: 'Start the test' }));
  await waitFor(() => expect(path()).toBe('/placement'));
});

test('someone new sees the front page, also after the first question', async () => {
  const { path } = await renderAt('/');
  expect(await screen.findByRole('link', { name: 'Start from zero' })).toHaveAttribute('href', '/welcome');
  const { path: next } = await renderAt('/welcome');
  await userEvent.click(await screen.findByRole('button', { name: 'Back' }));
  await waitFor(() => expect(next()).toBe('/'));
  expect(document.activeElement).toHaveTextContent('Learn Lithuanian with a stork');
  expect(document.title).toBe('Learn Lithuanian with Gandrius');
  expect(path()).toBe('/');
});

test('someone who has just made an account goes on to the first question', async () => {
  const { path } = await renderAt('/', { progress: { learner: ONA }, account: fakeAccount(ACCOUNT).service });
  await waitFor(() => expect(path()).toBe('/welcome'));
  // From there they can still say that they know some already.
  await userEvent.click(await screen.findByRole('button', { name: 'Back' }));
  expect(await screen.findByRole('link', { name: 'I know some already' })).toBeInTheDocument();
  expect(path()).toBe('/');
});

test('a learner whose lessons come back from the server leaves the first questions', async () => {
  const { path, store } = await renderAt('/welcome');
  const saved = {
    learner: crypto.randomUUID(),
    revision: 1,
    hearts: 5,
    nextHeartAt: null,
    lessonsDone: { 'raides-1': 1 },
    partsDone: {},
    goldAt: {},
    xpByDay: {},
    items: {},
    settings: { dailyGoal: 20, soundEffects: true, haptics: true, start: null },
  };
  act(() => store.takeOver(saved));
  await waitFor(() => expect(path()).toBe('/learn/1'));
});

test('before the first lesson, the path opens at the level from the first visit', async () => {
  const { path } = await renderAt('/', { progress: { start: { reason: 'work', level: 4 } } });
  await waitFor(() => expect(path()).toBe('/learn/4'));
});

test('a learner comes back to the furthest level they have started', async () => {
  const { path } = await renderAt('/', { done: ['raides-1', 'parduotuve-1'] });
  await waitFor(() => expect(path()).toBe('/learn/2'));
});

test.each(['/nowhere', '/learn/8', '/learn/one', '/topic/nothing', '/lesson/nothing', '/practice/nothing'])(
  '%s says that the page is not there',
  async (link) => {
    await renderAt(link);
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getAllByRole('main')).toHaveLength(1);
  },
);

test('a lesson that could not be loaded can be tried again', async () => {
  const lesson = vi.fn(load.lesson).mockRejectedValueOnce(new Error('no connection'));
  await renderAt('/lesson/raides-1', { load: { lesson } });
  await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('progressbar', { name: 'Lesson progress' })).toBeInTheDocument();
  expect(lesson).toHaveBeenCalledTimes(2);
});

test('topic notes that could not be loaded can be tried again, next to the tabs', async () => {
  const topic = vi.fn(load.topic).mockRejectedValueOnce(new Error('no connection'));
  await renderAt('/topic/raides', { load: { topic }, wide: true });
  const retry = await screen.findByRole('button', { name: 'Try again' });
  expect(screen.getAllByRole('main')).toHaveLength(1);
  expect(screen.getByRole('link', { name: 'Learn' })).toBeInTheDocument();
  await userEvent.click(retry);
  expect(await screen.findByRole('heading', { level: 1, name: 'Raidės' })).toBeInTheDocument();
  expect(topic).toHaveBeenCalledTimes(2);
});

test.each(['/topic/raides', '/lesson/raides-1'])(
  'on a phone, %s has a way back when it fails',
  async (address) => {
    const fail = () => Promise.reject(new Error('no connection'));
    const { path } = await renderAt(address, {
      load: { topic: fail, lesson: fail },
      wide: false,
      done: ['raides-1'],
    });
    await userEvent.click(await screen.findByRole('link', { name: 'Go to Learn' }));
    await waitFor(() => expect(path()).toMatch(/^\/learn\//));
  },
);

test('Learn goes back to the level that was open, and the focus follows to the new page', async () => {
  const { path } = await renderAt('/learn/5', { done: ['raides-1'] });
  await userEvent.click(await screen.findByRole('link', { name: 'Words' }));
  expect(await screen.findByRole('heading', { name: 'My words' })).toBeInTheDocument();
  expect(screen.getByRole('main')).toHaveFocus();
  expect(screen.getByRole('link', { name: 'Words' })).toHaveAttribute('aria-current', 'page');
  await userEvent.click(screen.getByRole('link', { name: 'Learn' }));
  await waitFor(() => expect(path()).toBe('/learn/5'));
});

test('a page without tabs changes neither the level that was open nor loses the focus', async () => {
  const { path, go } = await renderAt('/learn/5', { done: ['raides-1'], wide: true });
  expect(document.body).toHaveFocus();
  await go('/settings');
  await userEvent.click(await screen.findByRole('link', { name: 'What we save' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Back' }));
  await waitFor(() => expect(path()).toBe('/settings'));
  expect(await screen.findByRole('main')).toHaveFocus();
  await userEvent.click(screen.getByRole('link', { name: 'Learn' }));
  await waitFor(() => expect(path()).toBe('/learn/5'));
});

test('opening the app takes the focus nowhere', async () => {
  const { path } = await renderAt('/', { done: ['raides-1'], wide: true });
  await waitFor(() => expect(path()).toBe('/learn/1'));
  await screen.findByRole('main');
  expect(document.body).toHaveFocus();
});

test.each([
  ['/lesson/raides-1?hard=true', true, true],
  ['/lesson/raides-1?hard=true', false, false],
  ['/lesson/raides-1?hard=maybe', true, false],
  ['/lesson/raides-r', false, true],
])('%s, when the step is done: %s, is the hard lesson: %s', async (address, isDone, isHard) => {
  // Someone at the first of several lessons can't have the hard one yet.
  const steps = course.lesson('raides-1');
  if (steps) steps.parts = 3;
  await renderAt(address, { done: isDone ? ['raides-1'] : [] });
  await screen.findByRole('progressbar', { name: 'Lesson progress' });
  const { session } = JSON.parse(sessionStorage.getItem(LESSON_KEY) ?? '{}');
  expect(session.play.isHard).toBe(isHard);
});

test('a topic that the API no longer has leads back to Learn', async () => {
  await renderAt('/topic/raides', { load: { topic: async () => null } });
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Go to Learn' })).toBeInTheDocument();
  expect(screen.getAllByRole('main')).toHaveLength(1);
});

/* The old lesson hears of the new address before its page is gone. It mustn't be saved as the lesson that is there now. */
test.each([
  ['/words/w-kate/practice', '/words/w-suo/practice'],
  ['/practice/review', '/practice/weak'],
  ['/lesson/raides-1', '/lesson/raides-2'],
])('going from %s to %s starts the other one', async (from, to) => {
  const { go } = await renderAt(from, {
    progress: {
      items: {
        'w-kate': { strength: 1, dueAt: 1 },
        'w-suo': { strength: 0, dueAt: Date.now() + 86_400_000 },
      },
      lessonsDone: { 'raides-1': 1 },
    },
    load: { word: async () => ({ forms: [], uses: [] }) },
  });
  const lines = () => JSON.parse(sessionStorage.getItem(LESSON_KEY) ?? '{}').session.lesson.itemIds;
  const before = lines();
  await go(to);
  await waitFor(() => expect(lines()).not.toEqual(before));
});
