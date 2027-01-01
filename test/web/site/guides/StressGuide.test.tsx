import { fakeSound } from '@test/helpers/fakes';
import { louderIn, marked, withoutMarks } from '@test/helpers/unimorph';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { LinesProvider } from '@/app/services';
import { normalise, plain } from '@/engine/text';
import { StressGuide } from '@/site/guides/StressGuide';
import { siteCourse, siteRecordings } from '@/site/lines';

function open() {
  const sound = fakeSound();
  render(
    <LinesProvider course={siteCourse} sound={sound}>
      <StressGuide />
    </LinesProvider>,
  );
  return { sound };
}
/** The rows that show the parts of a word. */
const examples = () =>
  screen.getAllByRole('listitem').filter((row) => row.textContent?.includes('In parts:'));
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

// The line, and which form of which word it's about.
test.each([
  ['saulė', 'saulė', 'NOM;SG'],
  ['pieštukas', 'pieštukas', 'NOM;SG'],
  ['mokykla', 'mokykla', 'NOM;SG'],
  ['draugas', 'draugas', 'NOM;SG'],
  ['Aš matau katę.', 'katė', 'ACC;SG'],
  ['vakaras', 'vakaras', 'NOM;SG'],
  ['Čia trys dovanos.', 'dovana', 'NOM;PL'],
  ['Ieškau dovanos draugei.', 'dovana', 'GEN;SG'],
  ['vaisius', 'vaisius', 'NOM;SG'],
  ['Vaikai, valgykite vaisius!', 'vaisius', 'ACC;PL'],
])('the louder part shown with “%s” is where UniMorph has the mark', (line, word, tag) => {
  open();
  const [row] = examples().filter((each) =>
    within(each).queryByRole('button', { name: `Listen to ${line}` }),
  );
  const [, parts = '', louder] = /In parts: (.+)\. Part (\d)/.exec(row?.textContent ?? '') ?? [];
  const form = marked(word, tag);
  expect(parts.replaceAll(', ', '')).toBe(withoutMarks(form));
  expect(Number(louder)).toBe(louderIn(form, parts.split(', ')) + 1);
});

test('no example is missing in the test above', () => {
  open();
  expect(examples()).toHaveLength(10);
});

test('the marks are those of a dictionary', () => {
  open();
  for (const word of ['mokykla', 'brolis', 'vakaras'])
    expect(screen.getByRole('heading', { name: marked(word, 'NOM;SG') })).toBeInTheDocument();
});

test('every line has a recording', async () => {
  const { sound } = open();
  for (const pattern of screen.getAllByRole('button', { name: /^\d / })) {
    await userEvent.click(pattern);
    for (const button of screen.getAllByRole('button', { name: /^Listen to/ })) await userEvent.click(button);
  }
  const heard = new Set(vi.mocked(sound.say).mock.calls.map(([itemId]) => itemId));
  expect(heard.size).toBe(14);
  // As the real sound looks them up. It would fall back to the voice of the device.
  const hasRecording = (itemId: string) => siteRecordings.has(normalise(plain(siteCourse.item(itemId).lt)));
  expect([...heard].filter((itemId) => !hasRecording(itemId))).toEqual([]);
});
