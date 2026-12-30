import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { renderWith } from '@/test/fakes';
import { PlacementTest } from './PlacementTest';

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

test('a wrong answer shows the right one, and promises no second try, because the test asks nothing twice', async () => {
  const wrong = { ok: false };
  renderWith(<PlacementTest onPlaced={vi.fn()} onStart={vi.fn()} onSeePath={vi.fn()} onQuit={vi.fn()} />, {
    judge: { english: () => wrong, lithuanian: () => wrong },
  });
  const tiles = screen.getAllByRole('button').filter((button) => button.closest('main') && button.lang);
  await userEvent.click(tiles[0] as HTMLElement);
  await press('Check');
  const message = screen.getByText('Not quite').parentElement;
  expect(message).toHaveTextContent('It means');
  expect(message).not.toHaveTextContent('again');
});
