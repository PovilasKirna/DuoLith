import { fakeSound } from '@test/helpers/fakes';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { LinesProvider } from '@/app/services';
import { CasesGuide } from '@/site/guides/CasesGuide';
import { siteCourse } from '@/site/lines';

function open() {
  const sound = fakeSound();
  render(
    <LinesProvider course={siteCourse} sound={sound}>
      <CasesGuide />
    </LinesProvider>,
  );
  return { sound };
}
const row = (name: string) => {
  const cells = within(screen.getByRole('row', { name: new RegExp(`^${name}`) })).getAllByRole('cell');
  return cells.map((cell) => cell.textContent);
};

test('the table shows every form of the word they choose', async () => {
  open();
  expect(screen.getAllByRole('row')).toHaveLength(8);
  expect(row('Locative')).toEqual(['drauge', 'drauguose']);

  await userEvent.click(screen.getByRole('button', { name: /^kava/ }));

  expect(row('Genitive')).toEqual(['kavos', 'kavų']);
  expect(screen.getByRole('button', { name: /^kava/ })).toHaveAttribute('aria-pressed', 'true');
});

test('each case has a line to hear, with its ending apart', async () => {
  const { sound } = open();
  const cases = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.closest('li'));
  const endings = cases.map((each) => each?.querySelector('p[lang=lt] b')?.textContent);
  expect(endings).toEqual(['as', 'os', 'ui', 'ą', 'u', 'ėje', 'e']);

  await userEvent.click(screen.getByRole('button', { name: 'Listen to Negeriu kavos.' }));
  expect(sound.say).toHaveBeenCalledWith('5d-negeriu-kava');
});

test('it leads into the lessons', () => {
  open();
  expect(screen.getByRole('link', { name: 'Start the first lesson' })).toHaveAttribute('href', '/welcome');
});
