import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { renderAt } from '@/pages/renderAt';

test.each(['/#level-3', '/#klase-3'])('the old link %s opens level 3', async (link) => {
  const { path } = await renderAt(link);
  await waitFor(() => expect(path()).toBe('/learn/3'));
  expect(await screen.findByRole('heading', { level: 1, name: /^Level 3: / })).toBeInTheDocument();
});

test('a new learner starts at the welcome page', async () => {
  const { path } = await renderAt('/');
  await waitFor(() => expect(path()).toBe('/welcome'));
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

test('Learn goes back to the level that was open, and the focus follows to the new page', async () => {
  const { path } = await renderAt('/learn/5', { done: ['raides-1'] });
  await userEvent.click(await screen.findByRole('link', { name: 'Words' }));
  expect(await screen.findByRole('heading', { name: 'My words' })).toBeInTheDocument();
  expect(screen.getByRole('main')).toHaveFocus();
  expect(screen.getByRole('link', { name: 'Words' })).toHaveAttribute('aria-current', 'page');
  await userEvent.click(screen.getByRole('link', { name: 'Learn' }));
  await waitFor(() => expect(path()).toBe('/learn/5'));
});
