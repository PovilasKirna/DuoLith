import { fakeSound } from '@test/helpers/fakes';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { LinesProvider } from '@/app/services';
import data from '@/content/course.json';
import { FrontPage } from '@/site/FrontPage';
import { siteCourse } from '@/site/lines';
import { pages } from '@/site/pages';

function open() {
  const sound = fakeSound();
  render(
    <LinesProvider course={siteCourse} sound={sound}>
      <FrontPage />
    </LinesProvider>,
  );
  return { sound, exercise: within(screen.getByRole('region', { name: 'Try one' })) };
}

test('every number and name comes from the course', () => {
  open();
  const topics = data.levels.flatMap((level) => level.topics).length;
  const [words, phrases] = ['word', 'phrase'].map(
    (kind) => data.items.filter((item) => item.kind === kind).length,
  );
  expect(
    screen.getByText(`${topics} topics with ${words} words and ${phrases} phrases.`, { exact: false }),
  ).toBeInTheDocument();
  const levels = within(screen.getByRole('region', { name: /^Seven levels/ })).getAllByRole('listitem');
  expect(levels.map((level) => level.textContent)).toEqual(
    data.levels.map(({ number, name }) => `${number}${name}`),
  );
  expect(levels).toHaveLength(7);
});

test.each([
  ['aus', 'Yes!', 'right'],
  ['umi', 'Not quite.', 'wrong'],
])('the ending “%s” is answered at once with “%s”', async (ending, says, effect) => {
  const { sound, exercise } = open();
  expect(exercise.queryByRole('button', { name: 'Listen' })).not.toBeInTheDocument();

  await userEvent.click(exercise.getByRole('button', { name: ending }));

  expect(exercise.getByText(says)).toBeInTheDocument();
  expect(exercise.getByText(/cukrus becomes cukraus/)).toBeInTheDocument();
  expect(sound.effect).toHaveBeenCalledExactlyOnceWith(effect);
  await userEvent.click(exercise.getByRole('button', { name: 'Listen' }));
  expect(sound.say).toHaveBeenCalledWith('d-cukraus');
});

test('only the first tap is an answer', async () => {
  const { sound, exercise } = open();
  await userEvent.click(exercise.getByRole('button', { name: 'umi' }));
  await userEvent.click(exercise.getByRole('button', { name: /aus/ }));
  expect(exercise.getByText('Not quite.')).toBeInTheDocument();
  expect(sound.effect).toHaveBeenCalledOnce();
});

test('each guide has a card that leads to its page', () => {
  open();
  const cards = within(screen.getByRole('region', { name: /^Free guides/ })).getAllByRole('link');
  expect(cards.map((card) => card.getAttribute('href'))).toEqual(
    pages.map(({ path }) => path).filter((path) => path !== '/'),
  );
});
