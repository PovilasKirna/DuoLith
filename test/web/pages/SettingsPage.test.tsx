import { renderAt } from '@test/helpers/renderAt';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

test('the daily goal can be changed from its tab', async () => {
  const { progress } = await renderAt('/words', { done: ['raides-1'] });
  await userEvent.click(await screen.findByRole('link', { name: 'Settings' }));
  await userEvent.click(await screen.findByRole('button', { name: /^Daily goal.*Regular, 20 XP$/ }));
  const dialog = within(screen.getByRole('dialog'));
  await userEvent.click(dialog.getByRole('button', { name: /^Intense/ }));
  await userEvent.click(dialog.getByRole('button', { name: 'Done' }));
  expect(progress().progress.dailyGoal).toBe(50);
  expect(screen.getByRole('button', { name: /^Daily goal.*Intense, 50 XP$/ })).toBeInTheDocument();
});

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
