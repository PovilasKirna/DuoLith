import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { Button } from './Button';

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
