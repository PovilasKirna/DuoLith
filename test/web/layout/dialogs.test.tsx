import { renderAt } from '@test/helpers/renderAt';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { dayOf } from '@/engine/progress';

const open = async (name: RegExp) => {
  await userEvent.click(await screen.findByRole('button', { name }));
  return within(await screen.findByRole('dialog'));
};

test('hearts: says when the next one comes and offers practice', async () => {
  const nextHeartAt = Date.now() + 23.5 * 60_000;
  const { path } = await renderAt('/learn/1', { done: ['raides-1'], progress: { hearts: 2, nextHeartAt } });
  const dialog = await open(/^2 of 5 hearts$/);
  expect(dialog.getByRole('heading', { name: '2 hearts left' })).toBeInTheDocument();
  expect(dialog.getByText(/comes in 24 minutes/)).toBeInTheDocument();
  await userEvent.click(dialog.getByRole('link', { name: 'Practise for a heart' }));
  await screen.findByRole('button', { name: 'Quit lesson' });
  expect(path()).toBe('/practice/hearts');
});

test('hearts: a learner who has learnt nothing yet has nothing to practise', async () => {
  await renderAt('/learn/1', { progress: { hearts: 0, nextHeartAt: Date.now() + 60_000 } });
  const dialog = await open(/hearts$/);
  expect(dialog.getByRole('heading', { name: 'Out of hearts' })).toBeInTheDocument();
  expect(dialog.queryByRole('link')).not.toBeInTheDocument();
});

test('daily goal: a pick is saved at once', async () => {
  const { progress } = await renderAt('/learn/1', { done: ['raides-1'] });
  const dialog = await open(/^0 of 20 XP today$/);
  expect(dialog.getByRole('button', { name: /Regular/ })).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(dialog.getByRole('button', { name: /Intense/ }));
  expect(progress().progress.dailyGoal).toBe(50);
  expect(dialog.getByText('0 of 50 XP')).toBeInTheDocument();
});

test('streak: shows the last seven days, and closes with the keyboard', async () => {
  const xpByDay = { [dayOf(Date.now())]: 10, [dayOf(Date.now(), 1)]: 10, [dayOf(Date.now(), 3)]: 10 };
  await renderAt('/learn/1', { done: ['raides-1'], progress: { xpByDay } });
  const dialog = await open(/^Streak: 2 days$/);
  expect(dialog.getByRole('heading', { name: '2 day streak' })).toBeInTheDocument();
  const days = dialog.getAllByRole('listitem').map((day) => day.textContent);
  expect(days).toHaveLength(7);
  expect(days.map((day) => day?.endsWith(': practised'))).toEqual([
    false,
    false,
    false,
    true,
    false,
    true,
    true,
  ]);
  expect(days[6]).toMatch(/Today/);

  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^Streak/ })).toHaveFocus();
});

test('the level menu lists every level with its progress and works with the keyboard', async () => {
  const { path } = await renderAt('/learn/1', { done: ['raides-1'] });
  (await screen.findByRole('button', { name: 'Level 1' })).focus();
  await userEvent.keyboard('{Enter}');
  const levels = await screen.findAllByRole('menuitem');
  expect(levels).toHaveLength(7);
  expect(levels[0]).toHaveTextContent('1 of 79 lessons');
  expect(levels[0]).toHaveAttribute('aria-current', 'page');
  await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
  expect(await screen.findByRole('heading', { level: 1, name: /^Level 3/ })).toBeInTheDocument();
  expect(path()).toBe('/learn/3');
});
