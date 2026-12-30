import { renderAt } from '@test/helpers/renderAt';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

test('the switch turns the sound effects off', async () => {
  const { progress } = await renderAt('/settings', { done: ['raides-1'] });
  await userEvent.click(await screen.findByRole('switch', { name: /Sound effects/ }));
  expect(progress().progress.soundEffects).toBe(false);
  expect(screen.getByRole('switch')).not.toBeChecked();
});

test('only devices that can vibrate have a switch for it', async () => {
  await renderAt('/settings', { done: ['raides-1'], wide: true });
  expect(await screen.findByRole('switch', { name: /Sound effects/ })).toBeInTheDocument();
  expect(screen.queryByRole('switch', { name: /Vibration/ })).not.toBeInTheDocument();
  cleanup();

  Object.defineProperty(navigator, 'vibrate', { value: vi.fn(), configurable: true });
  // The fake screen says yes to every question when it's wide, so also to whether it's a touch screen.
  const { progress } = await renderAt('/settings', { done: ['raides-1'], wide: true });
  await userEvent.click(await screen.findByRole('switch', { name: /Vibration/ }));
  expect(progress().progress.haptics).toBe(false);
  Reflect.deleteProperty(navigator, 'vibrate');
});
