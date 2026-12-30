import { course } from '@test/helpers/engine';
import { renderAt } from '@test/helpers/renderAt';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { lessonsIn } from '@/layout/coursePath';

const nodes = async (topic: string) => {
  const section = await screen.findByRole('region', { name: topic });
  return within(section)
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label'));
};

test('each lesson says whether it is done, next, locked or a place to jump to', async () => {
  await renderAt('/learn/1', { done: ['raides-1'] });
  expect(await nodes('Raidės')).toEqual([
    'Letters, lesson 1, done',
    'Start: Letters, practice 1',
    'Letters, lesson 2, locked',
    'Letters, practice 2, locked',
    'Letters, review, locked',
  ]);
  expect(await nodes('Labas, mano vardas…')).toEqual([
    'Jump here? Hello, my name is…, lesson 1',
    'Hello, my name is…, practice 1, locked',
    'Hello, my name is…, reminder, locked',
    'Hello, my name is…, lesson 2, locked',
    'Hello, my name is…, practice 2, locked',
    'Hello, my name is…, review, locked',
  ]);
});

test('after a jump, the path goes on from there and the skipped topics stay open', async () => {
  await renderAt('/learn/1', { done: ['seima-1'] });
  expect((await nodes('Raidės'))[0]).toBe('Letters, lesson 1');
  expect((await nodes('Mano šeima'))[1]).toMatch(/^Start: /);
  expect(screen.getAllByRole('button', { name: /^Start: / })).toHaveLength(1);
});

test('the card of an open lesson starts it, by keyboard too', async () => {
  const { path } = await renderAt('/learn/1', { done: ['raides-p1'] });
  (await screen.findByRole('button', { name: /^Start: / })).focus();
  await userEvent.keyboard('{Enter}');
  const card = within(await screen.findByRole('dialog', { name: 'Raidės' }));
  expect(card.getByText('Lesson 2 · 6 lines')).toBeInTheDocument();
  await userEvent.tab();
  expect(card.getByRole('link', { name: 'Start +10 XP' })).toHaveFocus();
  await userEvent.keyboard('{Enter}');
  await waitFor(() => expect(path()).toBe('/lesson/raides-2'));
});

test('a locked lesson explains the jump and offers it', async () => {
  const { path } = await renderAt('/learn/1');
  await userEvent.click(await screen.findByRole('button', { name: 'Letters, review, locked' }));
  const card = within(await screen.findByRole('dialog'));
  expect(card.getByText('Review of all 12 lines in this topic')).toBeInTheDocument();
  expect(card.getByText(/they count as done when you finish/)).toBeInTheDocument();
  await userEvent.click(card.getByRole('link', { name: 'Jump here +10 XP' }));
  await waitFor(() => expect(path()).toBe('/lesson/raides-r'));
});

test('without hearts the card offers practice instead', async () => {
  const progress = { hearts: 0, nextHeartAt: Date.now() + 60_000 };
  await renderAt('/learn/1', { done: ['raides-1'], progress });
  await userEvent.click(await screen.findByRole('button', { name: /^Start: / }));
  const card = within(await screen.findByRole('dialog'));
  expect(card.getByRole('link')).toHaveAccessibleName('Practise for a heart');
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
