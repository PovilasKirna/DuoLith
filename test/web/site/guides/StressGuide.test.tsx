import { fakeSound } from '@test/helpers/fakes';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { LinesProvider } from '@/app/services';
import { StressGuide } from '@/site/guides/StressGuide';
import { siteCourse } from '@/site/lines';

function open() {
  const sound = fakeSound();
  render(
    <LinesProvider course={siteCourse} sound={sound}>
      <StressGuide />
    </LinesProvider>,
  );
  return { sound };
}
const genitive = () => {
  const cells = within(screen.getByRole('row', { name: /^Genitive/ })).getAllByRole('cell');
  return cells.map((cell) => cell.querySelector('.sr-only')?.textContent);
};

test('the table shows the louder part of every form of the word they choose', async () => {
  open();
  expect(screen.getAllByRole('row')).toHaveLength(8);
  expect(genitive()).toEqual([
    'In parts: bro, lio. Part 1, bro, is louder.',
    'In parts: bro, lių. Part 1, bro, is louder.',
  ]);
  expect(screen.getByRole('status')).toHaveTextContent('It never moves.');

  await userEvent.click(screen.getByRole('button', { name: '3 galva' }));

  expect(genitive()).toEqual([
    'In parts: gal, vos. Part 2, vos, is louder.',
    'In parts: gal, vų. Part 2, vų, is louder.',
  ]);
  expect(screen.getByRole('button', { name: '3 galva' })).toHaveAttribute('aria-pressed', 'true');
});

test('two lines with the same letters can be heard, each with its own louder part', async () => {
  const { sound } = open();
  const rows = screen.getAllByRole('heading', { name: 'dovanos' }).map((heading) => heading.closest('li'));
  expect(rows[0]).toHaveTextContent('Part 1, do, is louder.');
  expect(rows[1]).toHaveTextContent('Part 3, nos, is louder.');

  await userEvent.click(screen.getByRole('button', { name: 'Listen to Ieškau dovanos draugei.' }));
  expect(sound.say).toHaveBeenCalledWith('7d-ieskau-dovana-draugei');
});

test('every line has a recording', () => {
  open();
  for (const button of screen.getAllByRole('button', { name: /^Listen to/ })) expect(button).toBeEnabled();
});
