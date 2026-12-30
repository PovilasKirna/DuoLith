import { renderAt } from '@test/helpers/renderAt';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

test('is found from the settings, and says by which number a guest can be erased', async () => {
  const learner = '01a2c310-fc40-7a0b-a501-315501960732';
  await renderAt('/settings', { done: ['raides-1'], progress: { learner } });
  await userEvent.click(await screen.findByRole('link', { name: 'What we save' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'What we save' })).toBeInTheDocument();
  expect(screen.getByText(learner)).toBeInTheDocument();
});

test('is found before the first question, when there is no number yet', async () => {
  const { path } = await renderAt('/welcome');
  await userEvent.click(await screen.findByRole('link', { name: 'What we save' }));
  expect(path()).toBe('/privacy');
  expect(screen.queryByText(/by your number/)).not.toBeInTheDocument();
});
