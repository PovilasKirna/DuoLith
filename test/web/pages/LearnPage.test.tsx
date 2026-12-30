import { course } from '@test/helpers/engine';
import { renderAt } from '@test/helpers/renderAt';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { lessonsIn } from '@/layout/coursePath';

const nodes = async (topic: string) => {
  const section = await screen.findByRole('region', { name: topic });
  return within(section)
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label'));
};

const card = async (name: string | RegExp) => {
  await userEvent.click(await screen.findByRole('button', { name }));
  return within(await screen.findByRole('dialog'));
};
/** The buttons of a card, from top to bottom: what they say, how they look and where they go. */
const buttonsIn = (dialog: ReturnType<typeof within>) =>
  dialog
    .queryAllByRole('link')
    .map((link: HTMLElement) => [link.textContent, link.dataset.variant, link.getAttribute('href')]);

test('each step says its kind and whether it is gold, done, next, locked or a place to jump to', async () => {
  await renderAt('/learn/1', {
    done: ['raides-1', 'raides-p1'],
    progress: { partsDone: { 'raides-2': 1 }, goldAt: { 'raides-1': 1 } },
  });
  expect(await nodes('Raidės')).toEqual([
    'Letters, new, gold',
    'Letters, practice, done',
    'Start: Letters, new, lesson 2 of 3',
    'Letters, practice, locked',
    'Letters, test, locked',
  ]);
  expect((await nodes('Labas, mano vardas…')).slice(0, 3)).toEqual([
    'Jump here? Hello, my name is…, new',
    'Hello, my name is…, practice, locked',
    'Hello, my name is…, reminder, locked',
  ]);
  // Only the next section can be jumped to.
  expect((await nodes('Mano šeima'))[0]).toMatch(/locked$/);
});

test('after a jump, the path goes on from there and the skipped sections stay open', async () => {
  await renderAt('/learn/1', { progress: { partsDone: { 'seima-1': 1 } } });
  expect((await nodes('Raidės'))[0]).toBe('Letters, new, lesson 1 of 3');
  expect((await nodes('Mano šeima'))[0]).toMatch(/^Start: .+, lesson 2 of/);
  expect(screen.getAllByRole('button', { name: /^Start: / })).toHaveLength(1);
});

test('the card of an open step starts it, by keyboard too', async () => {
  const { path } = await renderAt('/learn/1', { progress: { partsDone: { 'raides-1': 1 } } });
  (await screen.findByRole('button', { name: /^Start: / })).focus();
  await userEvent.keyboard('{Enter}');
  const dialog = within(await screen.findByRole('dialog', { name: 'Raidės' }));
  expect(dialog.getByText('New · lesson 2 of 3')).toBeInTheDocument();
  await userEvent.tab();
  expect(dialog.getByRole('link', { name: 'Start +10 XP' })).toHaveFocus();
  await userEvent.keyboard('{Enter}');
  await waitFor(() => expect(path()).toBe('/lesson/raides-1'));
});

describe('gold is only for gold, on the card of', () => {
  const goldAt = { 'raides-1': 1, 'raides-r': 1 };
  const all = ['raides-1', 'raides-p1', 'raides-2', 'raides-p2', 'raides-r'];
  const again = (id: string) => ['Practise again +5 XP', 'secondary', `/lesson/${id}`];
  const goForGold = (id: string) => ['Go for gold +20 XP', 'default', `/lesson/${id}?hard=true`];

  test('a first lesson', async () => {
    await renderAt('/learn/1');
    const dialog = await card(/^Start: /);
    expect(dialog.getByText('New · lesson 1 of 3')).toBeInTheDocument();
    expect(buttonsIn(dialog)).toEqual([['Start +10 XP', 'secondary', '/lesson/raides-1']]);
  });

  test('a last lesson', async () => {
    await renderAt('/learn/1', { progress: { partsDone: { 'raides-1': 2 } } });
    const dialog = await card(/^Start: /);
    expect(dialog.getByText('New · lesson 3 of 3')).toBeInTheDocument();
    expect(buttonsIn(dialog)).toEqual([
      ['Start +10 XP', 'secondary', '/lesson/raides-1'],
      ['Hard, for gold +20 XP', 'default', '/lesson/raides-1?hard=true'],
    ]);
  });

  test('a finished step', async () => {
    await renderAt('/learn/1', { done: ['raides-1'] });
    const dialog = await card('Letters, new, done');
    expect(dialog.getByText('New · done')).toBeInTheDocument();
    expect(buttonsIn(dialog)).toEqual([again('raides-1'), goForGold('raides-1')]);
  });

  test('a golden step', async () => {
    await renderAt('/learn/1', { done: ['raides-1'], progress: { goldAt } });
    const dialog = await card('Letters, new, gold');
    expect(dialog.getByText('New · gold')).toBeInTheDocument();
    expect(buttonsIn(dialog)).toEqual([again('raides-1')]);
  });

  test('a test', async () => {
    await renderAt('/learn/1', { done: all.slice(0, 4) });
    const dialog = await card('Start: Letters, test');
    expect(buttonsIn(dialog)).toEqual([['Take the test +20 XP', 'default', '/lesson/raides-r?hard=true']]);
  });

  test('a test that is done', async () => {
    await renderAt('/learn/1', { done: all });
    expect(buttonsIn(await card('Letters, test, done'))).toEqual([goForGold('raides-r')]);
  });

  test('a golden test', async () => {
    await renderAt('/learn/1', { done: all, progress: { goldAt } });
    expect(buttonsIn(await card('Letters, test, gold'))).toEqual([again('raides-r')]);
  });
});

test('a reminder says which section it brings back', async () => {
  await renderAt('/learn/1', { done: ['labas-1', 'labas-p1'] });
  const dialog = await card(/^Start: .+, reminder/);
  expect(dialog.getByText(/^What you learnt in/)).toHaveTextContent(
    'What you learnt in Raidės, so that it stays.',
  );
});

test('a locked step says what comes first, and can’t be started', async () => {
  await renderAt('/learn/1', { done: ['raides-1'] });
  const inSection = await card('Letters, test, locked');
  expect(inSection.getByText('Practice comes first, step 2 of 5 in this section.')).toBeInTheDocument();
  expect(buttonsIn(inSection)).toEqual([]);
  await userEvent.keyboard('{Escape}');
  const [first] = screen.getAllByRole('button', { name: 'My family, new, locked' });
  if (first) await userEvent.click(first);
  const later = await screen.findByRole('dialog', { name: 'Mano šeima' });
  expect(later).toHaveTextContent('Labas, mano vardas… comes first, the section before this one.');
});

test('the next section can be jumped to', async () => {
  await renderAt('/learn/1');
  const dialog = await card(/^Jump here\?/);
  expect(dialog.getByText(/^Start here if you know/)).toBeInTheDocument();
  expect(buttonsIn(dialog)).toEqual([['Start +10 XP', 'secondary', '/lesson/labas-1']]);
});

test('without hearts the card offers practice instead', async () => {
  const progress = { hearts: 0, nextHeartAt: Date.now() + 60_000 };
  await renderAt('/learn/1', { done: ['raides-1'], progress });
  expect(buttonsIn(await card(/^Start: /))).toEqual([
    ['Practise for a heart', 'secondary', '/practice/hearts'],
  ]);
});

test('level 7 shows every topic, and a finished level says so', async () => {
  const level = course.levels[6];
  if (!level) throw new Error('No level 7');
  const lessons = lessonsIn(level);
  await renderAt('/learn/7', { done: lessons.map(({ id }) => id) });
  expect(await screen.findAllByRole('region')).toHaveLength(level.topics.length);
  expect(screen.getAllByRole('button', { name: /, done$/ })).toHaveLength(lessons.length);
  expect(screen.getByText('You’ve finished level 7.')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Go to level/ })).not.toBeInTheDocument();
});

test('wide screens show the side panel, with the words that are due', async () => {
  await renderAt('/learn/1', { done: ['raides-1'], wide: true });
  const panel = within(await screen.findByRole('complementary', { name: 'Your progress' }));
  expect(panel.getByText('katė, šuo, žuvis')).toBeInTheDocument();
  expect(panel.getByRole('link', { name: 'Practise 6 lines' })).toHaveAttribute('href', '/practice/review');
  expect(panel.getByRole('link', { name: /^Level 1: / })).toHaveAttribute('aria-current', 'page');
  expect(screen.getAllByRole('navigation')).toHaveLength(1);
});

test('a lesson for gold loads behind its moment', async () => {
  const { path } = await renderAt('/learn/1', { progress: { partsDone: { 'raides-1': 2 } } });
  const dialog = await card(/^Start: /);
  await userEvent.click(dialog.getByRole('link', { name: 'Hard, for gold +20 XP' }));
  expect(path()).toBe('/learn/1');
  const moment = document.querySelector('[data-moment="hard"]');
  await userEvent.click(moment as Element);
  await waitFor(() => expect(path()).toBe('/lesson/raides-1'));
  expect(moment).not.toBeInTheDocument();
});
