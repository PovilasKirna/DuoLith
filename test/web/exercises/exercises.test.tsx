import { course, gerti, puseKeturiu, suniMatoKate } from '@test/helpers/engine';
import { fakeSound, renderWith } from '@test/helpers/fakes';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import type { Services } from '@/app/services';
import { createCourse } from '@/engine/course';
import { judge } from '@/engine/judge';
import { Exercise, type ExerciseType } from '@/exercises/Exercise';
import type { Reply, StepOf } from '@/types';

type Step = StepOf<ExerciseType>;

/** Shows an exercise by itself. `mark` and `given` are about the current answer, or null while there is none. */
function show(step: Step, services: Partial<Services> = {}) {
  let latest: Reply | null = null;
  const onFinish = vi.fn();
  const props = {
    step,
    onReady: (next: Reply | null) => {
      latest = next;
    },
    onFinish,
  };
  const view = renderWith(<Exercise {...props} verdict={null} />, { judge, ...services });
  return {
    say: view.services.sound.say,
    onFinish,
    mark: () => latest?.mark() ?? null,
    given: () => latest?.given ?? null,
    button: (name: string | RegExp) => screen.getByRole('button', { name }),
  };
}
const click = (element: HTMLElement) => userEvent.click(element);
const line = () => within(screen.getByRole('group', { name: 'Your answer' }));
const bank = () => within(screen.getByRole('group', { name: 'Words to use' }));

const letter: Step = { type: 'letter', itemId: 'l-suo', options: ['s', 'š', 'z', 'ž'] };
const ending: Step = { type: 'ending', itemId: 'd-cukraus', options: ['ų', 'aus', 'umi'] };
const picture: Step = { type: 'picture', itemId: 'c-kava', options: ['w-obuolys', 'c-kava', 'w-namas'] };
const sentence: Step = {
  type: 'sentence',
  itemId: '2p-ar-turi-broli',
  tiles: ['brolį', 'kaina', 'ar', 'turi'],
};

test('letter: says the word once, and puts the picked letter in the gap', async () => {
  const { say, mark, given, button } = show(letter);
  await waitFor(() => expect(say).toHaveBeenCalledWith('l-suo'));
  expect(mark()).toBeNull();
  await click(button('š'));
  expect(screen.getByText('uo', { exact: false }).textContent).toContain('š');
  expect(mark()?.ok).toBe(true);
  expect(given()).toBe('š');
  await click(button('s'));
  expect(mark()).toMatchObject({ ok: false, note: expect.stringContaining('ship') });
  expect(say).toHaveBeenCalledTimes(1);
});

test('syllables: they build the word, and nothing counts before the last place is filled', async () => {
  const build: Step = {
    type: 'syllables',
    itemId: '2w-sasiuvinis',
    tiles: ['vi', 'sa', 'są', 'nis', 'siu', 'nys'],
  };
  const { say, mark, given, button } = show(build, { course });
  await waitFor(() => expect(say).toHaveBeenCalledWith('2w-sasiuvinis'));
  expect(screen.getByRole('img', { name: 'notebook' })).toBeInTheDocument();
  for (const part of ['są', 'siu', 'vi']) await click(button(part));
  expect(mark()).toBeNull();
  expect(screen.getByRole('group', { name: 'Your answer' })).toHaveAccessibleDescription('3 of 4 parts');
  await click(button('nys'));
  // Every place is taken, so another one doesn't fit.
  await click(button('nis'));
  expect(given()).toBe('sąsiuvinys');
  expect(mark()?.ok).toBe(false);
  await click(line().getByRole('button', { name: 'nys' }));
  expect(mark()).toBeNull();
  await click(button('nis'));
  expect(mark()?.ok).toBe(true);
});

describe('table', () => {
  const step: Step = {
    type: 'table',
    itemId: gerti.id,
    gaps: [1, 3, 4],
    tiles: ['geriate', 'gerk', 'geri', 'geriame'],
  };
  const start = () => show(step, { course: createCourse({ levels: [], items: [gerti] }) });
  const cells = () => screen.getAllByRole('cell').map((cell) => cell.textContent);

  test('a tile goes into the first empty place, and a tap takes it out again', async () => {
    const { mark, given, button } = start();
    expect(screen.getByRole('columnheader', { name: 'Now' })).toBeInTheDocument();
    expect(cells()).toEqual(['geriu', 'Empty', 'geria', 'Empty', 'Empty']);
    for (const form of ['geri', 'gerk', 'geriate']) await click(button(form));
    expect(cells()).toEqual(['geriu', 'geri', 'geria', 'gerk', 'geriate']);
    // Every place is taken, so another one doesn't fit.
    await click(button('geriame'));
    expect(given()).toBe('geri, gerk, geriate');
    expect(mark()).toMatchObject({ ok: false, note: 'tu ends in -i, mes in -iame and jūs in -iate.' });
    await click(button('mes gerk'));
    expect(mark()).toBeNull();
    await click(button('geriame'));
    expect(mark()?.ok).toBe(true);
  });

  test('the number keys put a tile in and take it out', async () => {
    const { given } = start();
    await userEvent.keyboard('314');
    expect(cells()).toEqual(['geriu', 'geri', 'geria', 'geriate', 'geriame']);
    await userEvent.keyboard('1');
    expect(given()).toBeNull();
    expect(cells()).toEqual(['geriu', 'geri', 'geria', 'Empty', 'geriame']);
  });

  test('from the keyboard, the focus goes on to the next tile, and back with the one that is taken out', async () => {
    const { button } = start();
    button('geriate').focus();
    await userEvent.keyboard('{Enter}');
    expect(button('gerk')).toHaveFocus();
    button('tu geriate').focus();
    await userEvent.keyboard('{Enter}');
    expect(button('geriate')).toHaveFocus();
  });
});

test('pair: they hear the sentence, and pick who does it', async () => {
  const pair: Step = {
    type: 'pair',
    itemId: suniMatoKate.id,
    options: [suniMatoKate.swapped, suniMatoKate.en],
  };
  const own = createCourse({ levels: [], items: [suniMatoKate] });
  const { say, mark, given, button } = show(pair, { course: own });
  expect(screen.getByRole('heading', { name: 'Who sees whom?' })).toBeInTheDocument();
  await waitFor(() => expect(say).toHaveBeenCalledWith(suniMatoKate.id));
  await click(button('The dog sees the cat.'));
  expect(mark()).toMatchObject({ ok: false, note: expect.stringContaining('šunį, says whom') });
  expect(given()).toBe('The dog sees the cat.');
  await userEvent.keyboard('2');
  expect(mark()).toMatchObject({ ok: true, note: expect.stringContaining('šunį, says whom') });
});

const theTime = (heard: boolean): Step => ({
  type: 'number',
  itemId: puseKeturiu.id,
  options: ['4:30', '3:30', '4:00', '3:00'],
  heard,
});
const withTheTime = { course: createCourse({ levels: [], items: [puseKeturiu] }) };

test('number: they hear a time, and pick its clock', async () => {
  const { say, mark, button } = show(theTime(true), withTheTime);
  expect(screen.getByRole('heading', { name: 'What time is it?' })).toBeInTheDocument();
  await waitFor(() => expect(say).toHaveBeenCalledWith(puseKeturiu.id));
  expect(screen.queryByText(puseKeturiu.lt)).not.toBeInTheDocument();
  await click(button('4:30'));
  expect(mark()).toEqual({ ok: false, note: puseKeturiu.tip });
  await userEvent.keyboard('2');
  expect(mark()).toEqual({ ok: true, note: puseKeturiu.tip });
});

test('number: someone who can’t listen now reads it', async () => {
  const { say, mark, button } = show(theTime(false), withTheTime);
  expect(screen.getByText(puseKeturiu.lt)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Listen' })).not.toBeInTheDocument();
  await click(button('3:30'));
  expect(mark()).toMatchObject({ ok: true });
  expect(say).not.toHaveBeenCalled();
});

test('letter: the slow speaker plays it slowly', async () => {
  const { say, button } = show(letter);
  await click(button('Listen slowly'));
  expect(say).toHaveBeenLastCalledWith('l-suo', { slow: true });
});

test('a device that refuses to play gets a hint', async () => {
  show(letter, { sound: { ...fakeSound(), say: vi.fn(async () => false) } });
  expect(await screen.findByText('Tap the speaker to listen')).toBeInTheDocument();
});

test('picture: says each word that is picked, but not again for a second tap', async () => {
  const { say, mark, given, button } = show(picture);
  await click(button('obuolys'));
  await click(button('obuolys'));
  expect(vi.mocked(say).mock.calls).toEqual([['w-obuolys']]);
  expect(mark()?.ok).toBe(false);
  expect(given()).toBe('w-obuolys');
  await click(button('kava'));
  expect(mark()?.ok).toBe(true);
});

test('word: marks the picked meaning', async () => {
  const { say, mark, given, button } = show({
    type: 'word',
    itemId: 'c-kava',
    options: ['w-obuolys', 'c-kava'],
  });
  await waitFor(() => expect(say).toHaveBeenCalledWith('c-kava'));
  await click(button('coffee'));
  expect(mark()?.ok).toBe(true);
  await click(button('apple'));
  expect(mark()?.ok).toBe(false);
  expect(given()).toBe('w-obuolys');
});

test('sentence: tiles go to the line in order, come back, and leave no answer when all are out', async () => {
  const { say, mark, given } = show(sentence);
  for (const word of ['ar', 'brolį', 'turi']) await click(bank().getByRole('button', { name: word }));
  expect(mark()?.ok).toBe(false);
  expect(given()).toBe('ar brolį turi');
  expect(bank().queryByRole('button', { name: 'ar' })).toBeNull();

  await click(line().getByRole('button', { name: 'brolį' }));
  await click(bank().getByRole('button', { name: 'brolį' }));
  expect(
    line()
      .getAllByRole('button')
      .map((tile) => tile.textContent),
  ).toEqual(['ar', 'turi', 'brolį']);
  expect(mark()?.ok).toBe(true);

  for (const word of ['ar', 'turi', 'brolį']) await click(line().getByRole('button', { name: word }));
  expect(mark()).toBeNull();
  expect(say).not.toHaveBeenCalled();
});

test('sentence: the keyboard moves on to the next tile instead of losing its place', async () => {
  show(sentence);
  bank().getByRole('button', { name: 'kaina' }).focus();
  await userEvent.keyboard('{Enter}');
  expect(bank().getByRole('button', { name: 'ar' })).toHaveFocus();
});

test('sentence: a number key places its tile and takes it out again', async () => {
  show(sentence);
  await userEvent.keyboard('3');
  expect(line().getByRole('button', { name: 'ar' })).toBeInTheDocument();
  await userEvent.keyboard('3');
  expect(line().queryByRole('button')).toBeNull();
});

test('meaning: builds the English and says the Lithuanian first', async () => {
  const tiles = ['have', 'you', 'brother', 'do', 'a', 'tea'];
  const { say, mark, given } = show({ type: 'meaning', itemId: '2p-ar-turi-broli', tiles });
  await waitFor(() => expect(say).toHaveBeenCalledTimes(1));
  for (const word of ['do', 'you', 'have', 'a', 'brother'])
    await click(bank().getByRole('button', { name: word }));
  expect(mark()?.ok).toBe(true);
  expect(given()).toBe('do you have a brother');
});

test('tapHear: accepts only the line that was heard', async () => {
  const { say, mark, given } = show({ type: 'tapHear', itemId: 'g-labas', tiles: ['sveikas', 'labas'] });
  await waitFor(() => expect(say).toHaveBeenCalledTimes(1));
  await click(bank().getByRole('button', { name: 'sveikas' }));
  expect(mark()?.ok).toBe(false);
  expect(given()).toBe('sveikas');
});

test('typing: letter keys go in at the cursor, and numbers are ordinary text', async () => {
  const { say, mark, given, button } = show({ type: 'typing', itemId: 'g-labas', heard: false });
  const field = screen.getByLabelText<HTMLInputElement>('Your answer');
  await userEvent.type(field, 'ab1');
  field.setSelectionRange(1, 1);
  await click(button('š'));
  expect(field).toHaveValue('ašb1');
  expect(field.selectionStart).toBe(2);
  expect(field).toHaveFocus();
  await userEvent.clear(field);
  expect(mark()).toBeNull();
  await userEvent.type(field, 'labas');
  expect(mark()?.ok).toBe(true);
  expect(given()).toBe('labas');
  expect(say).not.toHaveBeenCalled();
});

test('ending: stays silent and explains a wrong form', async () => {
  const { say, mark, given, button } = show(ending);
  expect(screen.getByRole('heading', { name: 'Choose the ending' })).toBeInTheDocument();
  await click(button('ų'));
  expect(mark()?.ok).toBe(false);
  expect(given()).toBe('ų');
  expect(mark()?.note).toMatch(/^cukrų is the accusative\. /);
  expect(say).not.toHaveBeenCalled();
});

test('match: a tapped card looks picked, and a found pair turns green at once and stays green', async () => {
  const { button } = show({ type: 'match', itemIds: ['w-kate', 'w-suo', 'w-zuvis'] });
  await click(button('katė'));
  expect(button('katė')).toHaveAttribute('aria-pressed', 'true');
  expect(button('katė')).toHaveClass('border-pick-line');
  await click(button('cat'));
  for (const word of ['katė, right', 'cat, right']) expect(button(word)).toHaveClass('border-meadow');
  await click(button('šuo'));
  for (const word of ['katė, right', 'cat, right']) expect(button(word)).toHaveClass('border-meadow');
  expect(button('dog')).toHaveClass('border-line');
});

test('match: finishes when every pair is found, and counts the wrong tries', async () => {
  const { onFinish, button } = show({ type: 'match', itemIds: ['w-kate', 'w-suo', 'w-zuvis'] });
  await click(button('katė'));
  await click(button('dog'));
  expect(screen.getByText('Not a pair')).toBeInTheDocument();
  for (const word of ['cat', 'katė', 'šuo', 'dog', 'žuvis']) await click(button(new RegExp(`^${word}`)));
  expect(onFinish).not.toHaveBeenCalled();
  await click(button('fish'));
  expect(onFinish).toHaveBeenCalledExactlyOnceWith({ ok: true, note: '1 wrong try on the way.' });
});
