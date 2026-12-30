import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Button } from '@/ui/Button';

const ticks = () => document.querySelectorAll('input[switch]').length;

beforeEach(() => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X)',
  );
  Object.defineProperty(HTMLInputElement.prototype, 'switch', { value: true, configurable: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLInputElement.prototype, 'switch');
});

test('one tap flips the hidden switch and presses the button once', async () => {
  const onClick = vi.fn();
  render(<Button onClick={onClick}>Check</Button>);
  const cover = document.querySelector('.tap-tick') as HTMLElement;
  await userEvent.click(cover);
  expect(onClick).toHaveBeenCalledOnce();
  expect(cover.querySelector('input')).toHaveProperty('checked', true);
});

test('the cover stays when the words on the button change, and isn’t announced', () => {
  const { rerender } = render(<Button>Check</Button>);
  rerender(<Button>Continue</Button>);
  expect(ticks()).toBe(1);
  expect(screen.getByRole('button')).toHaveAccessibleName('Continue');
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
});

test('a button that can’t be pressed doesn’t tick, and neither do other devices', () => {
  const { unmount } = render(<Button disabled>Check</Button>);
  expect(ticks()).toBe(0);
  unmount();
  vi.restoreAllMocks();
  render(<Button>Check</Button>);
  expect(ticks()).toBe(0);
});
