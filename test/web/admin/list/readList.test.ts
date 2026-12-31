import { expect, test } from 'vitest';
import { readList, replaceInList } from '@/admin/list/readList';

const FIRST = { lesson: 1, isPractice: false };
const read = (text: string) => readList(text, FIRST, 2);
const linesOf = (text: string) => read(text).map(({ line, why }) => line ?? why);

test('a list has words, sentences and ending drills, each with what belongs to it', () => {
  const list = `Lesson 1
brolis = brother
  syllables: BRO-lis
Turiu {brolis:acc}. = I have a brother.
  rule: turėti
  avoid: dat, ins

Practice 2:
Mėgstu duoną. = I like bread.
  also: Aš mėgstu duoną, taip.
  also: Duoną mėgstu.
  wrong tiles: pieną, sūris`;

  expect(read(list)).toEqual([
    {
      ...{ number: 2, text: 'brolis = brother', place: FIRST },
      line: { kind: 'word', lt: 'brolis', en: 'brother', syllables: 'BRO-lis' },
    },
    {
      ...{ number: 4, text: 'Turiu {brolis:acc}. = I have a brother.', place: FIRST },
      line: {
        ...{ kind: 'frame', frame: 'Turiu {brolis:acc}.', en: 'I have a brother.' },
        ...{ rule: 'turėti', avoid: ['dat', 'ins'] },
      },
    },
    {
      ...{ number: 9, text: 'Mėgstu duoną. = I like bread.', place: { lesson: 2, isPractice: true } },
      line: {
        ...{ kind: 'phrase', lt: 'Mėgstu duoną.', en: 'I like bread.' },
        ...{ alternatives: ['Aš mėgstu duoną, taip.', 'Duoną mėgstu.'], decoys: ['pieną', 'sūris'] },
      },
    },
  ]);
});

test('two columns of a spreadsheet and the marks of a list are fine too', () => {
  expect(linesOf('brolis\tbrother\r\n- Kas tai? = What is it?\r\n* du = 1 + 1 = 2')).toMatchObject([
    { kind: 'word', lt: 'brolis', en: 'brother' },
    { kind: 'phrase', lt: 'Kas tai?', en: 'What is it?' },
    { kind: 'word', lt: 'du', en: '1 + 1 = 2' },
  ]);
});

test('a gap at the start of a sentence gets its capital by itself', () => {
  expect(linesOf('{brolis:nom} yra čia. = The brother is here.\nrule: who')).toMatchObject([
    { frame: '{^brolis:nom} yra čia.' },
  ]);
});

test.each([
  ['brolis', 'It needs the Lithuanian, then “=”, then the English.'],
  ['brolis = ', 'It needs the Lithuanian, then “=”, then the English.'],
  ['brolis\tbrother\tnoun', 'It has more than two columns.'],
  ['also: Labas.', 'There’s no line above it that it belongs to.'],
  ['Lesson 3', 'This topic has no lesson 3.'],
  ['Labas. = Hello.\nsyllables: LA-bas', 'A phrase can’t have “syllables:”.'],
  ['labas = hello\nalso: sveikas', 'A word can’t have “also:”.'],
  ['labas = hello\nsyllables:', 'There’s nothing after “syllables:”.'],
  ['Turiu {brolis}. = I have a brother.\nrule: turėti', 'Its gap has to look like this: {brolis:acc}.'],
  ['Turiu {brolis:acc}. = I have a brother.', 'It needs one rule under it, such as “rule: turėti”.'],
  ['Practice 1\nlabas = hello', 'Only phrases go into Practice. They end with “.”, “?” or “!”.'],
  [`${'a'.repeat(201)} = long`, 'It’s longer than 200 letters.'],
  ['Labas. = Hello.\nwrong tiles: '.concat('ne,'.repeat(21)), 'It has more than 20 answers or wrong tiles.'],
])('what can’t be read says why: %s', (list, why) => {
  expect(linesOf(list)).toEqual([why]);
});

test('only one tile has to be short enough, not all of them together', () => {
  const tiles = Array.from({ length: 20 }, (_, at) => `kepurėlės${at}`);
  expect(linesOf(`Labas. = Hello.\nwrong tiles: ${tiles.join(', ')}`)).toMatchObject([{ decoys: tiles }]);
  expect(linesOf(`Labas. = Hello.\nwrong tiles: ne, ${'a'.repeat(201)}`)).toEqual([
    'It’s longer than 200 letters.',
  ]);
});

test('a word is replaced in the Lithuanian, not in the English', () => {
  const list =
    'Rima geria. = Geria, she drinks.\n  also: Ji geria.\n- wrong tiles: geria\n  syllables: geria\ngeria\tgeria';
  expect(replaceInList(list, 'geria', 'valgo')).toBe(
    'Rima valgo. = Geria, she drinks.\n  also: Ji valgo.\n- wrong tiles: valgo\n  syllables: geria\nvalgo\tgeria',
  );
});
