import { renderAt } from '@test/helpers/renderAt';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

test('opens from the settings, and goes back there', async () => {
  const { path } = await renderAt('/settings', { done: ['raides-1'], wide: true });
  await userEvent.click(await screen.findByRole('link', { name: 'Terms of use' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Terms of use' })).toHaveFocus();
  await userEvent.click(screen.getByRole('button', { name: 'Back' }));
  await waitFor(() => expect(path()).toBe('/settings'));
});

test('is found before the first question', async () => {
  await renderAt('/');
  expect(await screen.findByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
});

test('leads to what we save, and back to the terms', async () => {
  const { path } = await renderAt('/terms');
  await userEvent.click(await screen.findByRole('link', { name: 'What we save' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'What we save' })).toHaveFocus();
  await userEvent.click(screen.getByRole('button', { name: 'Back' }));
  await waitFor(() => expect(path()).toBe('/terms'));
});
