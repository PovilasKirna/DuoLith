import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { Button } from '@/ui/Button';

test('a disabled button does not react', async () => {
  const press = vi.fn();
  render(
    <Button disabled onClick={press}>
      Check
    </Button>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(press).not.toHaveBeenCalled();
});

test('a link gets the look and stays a link', () => {
  render(
    <Button asChild variant="secondary">
      <a href="/words">My words</a>
    </Button>,
  );
  expect(screen.getByRole('link', { name: 'My words' })).toHaveClass('key', 'bg-ground');
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

test('a class from outside beats the size and the variant', () => {
  render(
    <Button variant="ghost" size="icon" className="absolute size-12 text-ink">
      x
    </Button>,
  );
  const button = screen.getByRole('button');
  expect(button).toHaveClass('absolute', 'size-12', 'text-ink');
  expect(button).not.toHaveClass('relative');
  expect(button).not.toHaveClass('size-11');
  expect(button).not.toHaveClass('text-muted');
});
