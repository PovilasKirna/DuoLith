import { renderWith } from '@test/helpers/fakes';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { PlacementTest } from '@/onboarding/PlacementTest';

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

test('a wrong answer shows the right one, and promises no second try. What was answered is saved', async () => {
  const wrong = { ok: false };
  const { services } = renderWith(
    <PlacementTest onPlaced={vi.fn()} onStart={vi.fn()} onSeePath={vi.fn()} onQuit={vi.fn()} />,
    {
      judge: { english: () => wrong, lithuanian: () => wrong },
    },
  );
  const tiles = screen.getAllByRole('button').filter((button) => button.closest('main') && button.lang);
  const [tile] = tiles;
  await userEvent.click(tile as HTMLElement);
  await press('Check');
  const message = screen.getByText('Not quite').parentElement;
  expect(message).toHaveTextContent('It means');
  expect(message).not.toHaveTextContent('again');
  expect(services.progress.recordPlacementAnswer).toHaveBeenCalledExactlyOnceWith({
    itemId: expect.any(String),
    ok: false,
    attempt: { exercise: 'meaning', given: tile?.textContent?.replace(/\d$/, '') },
  });
});
