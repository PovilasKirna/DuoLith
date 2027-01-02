import { expect, test } from 'vitest';
import { readList, replaceInList } from '@/admin/list/readList';

const FIRST = { lesson: 1, isPractice: false };
const PICTURES = [
  { id: 'w-kate', lt: 'katė' },
  { id: 'w-suo', lt: 'šuo' },
  { id: 'w-lapas', lt: 'lapas' },
  { id: '2w-lapas', lt: 'lapas' },
];
const read = (text: string) => readList(text, FIRST, 2, PICTURES);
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
        ...{ rule: 'turėti', avoid: ['dat', 'ins'], syllables: null },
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

test('what goes under a line can make it a table, a pair, a number, or an ending with its stress', () => {
  const list = `gerti = to drink
  time: Used to
[Šunį] mato katė. = The cat [sees] the dog.
  whom: šuo
  who: Katė
Pusė keturių. = Half past three.
  shows: 3:30
penkiolika = fifteen
  shows: 15
Negeriu {kava:gen}. = I don’t drink coffee.
  rule: negerti
  syllables: ka-VOS`;
  expect(linesOf(list)).toEqual([
    { kind: 'table', lt: 'gerti', en: 'to drink', form: 'frq' },
    { kind: 'pair', lt: '[Šunį] mato katė.', en: 'The cat [sees] the dog.', who: 'w-kate', whom: 'w-suo' },
    { kind: 'number', lt: 'Pusė keturių.', en: 'Half past three.', shows: '3:30' },
    { kind: 'number', lt: 'penkiolika', en: 'fifteen', shows: '15' },
    {
      ...{ kind: 'frame', frame: 'Negeriu {kava:gen}.', en: 'I don’t drink coffee.' },
      ...{ rule: 'negerti', avoid: [], syllables: 'ka-VOS' },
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
  ['Practice 1\nlabas = hello', 'Only phrases and talks go into Practice. Phrases end with “.”, “?” or “!”.'],
  ['labas = hello\nsyllables: LA-bas\nsyllables: la-BAS', 'It has “syllables:” twice.'],
  ['gerti = to drink\ntime: now', 'A table can have these times: present, past, future, used to, would.'],
  ['Labas. = Hello.\nshows: 5\nalso: Sveiki.', 'A price, a time or a number can’t have “also:”.'],
  [
    'Practice 1\nPenki. = Five.\nshows: 5',
    'Only phrases and talks go into Practice. Phrases end with “.”, “?” or “!”.',
  ],
  [
    '[Šunį] mato katė. = The cat [sees] the dog.\nwho: katė',
    'It needs “who:” and “whom:” under it, such as “who: katė”.',
  ],
  [
    '[Šunį] mato lapė. = The fox [sees] the dog.\nwho: lapė\nwhom: šuo',
    'The course has no word “lapė” with a picture.',
  ],
  [
    '[Lapą] mato katė. = The cat [sees] the leaf.\nwho: katė\nwhom: lapas',
    'The course has “lapas” twice. Add this one with “Add a line”.',
  ],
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

const TALK = `Talk: At the café
  person: The waiter, Žilvinas
  person: Ona, rima
  The waiter: Ko norėtumėte? = What would you like?
  Ona: Norėčiau arbatos. = I’d like some tea.
  question: What does Ona want? = Tea
  wrong: Coffee
  wrong: Milk, with sugar
  reply to: 1
  wrong: Štai jūsų sąskaita.
  wrong: Ko norėtumėte?`;

test('a talk has its people, its lines and its questions under it', () => {
  const found = read(`Practice 2\n${TALK}\n\nMėgstu duoną. = I like bread.\n  also: Aš mėgstu duoną.`);
  const place = { lesson: 2, isPractice: true };
  expect(found).toMatchObject([
    { number: 2, text: 'Talk: At the café', place },
    { number: 14, place, line: { kind: 'phrase', alternatives: ['Aš mėgstu duoną.'] } },
  ]);
  expect(found[0]?.line).toEqual({
    ...{ kind: 'talk', en: 'At the café' },
    people: [
      { name: 'The waiter', voice: 'zilvinas' },
      { name: 'Ona', voice: 'rima' },
    ],
    turns: [
      { who: 'The waiter', lt: 'Ko norėtumėte?', en: 'What would you like?' },
      { who: 'Ona', lt: 'Norėčiau arbatos.', en: 'I’d like some tea.' },
    ],
    questions: [
      {
        replyTo: null,
        question: 'What does Ona want?',
        answer: 'Tea',
        wrong: ['Coffee', 'Milk, with sugar'],
      },
      { replyTo: 1, question: null, answer: null, wrong: ['Štai jūsų sąskaita.', 'Ko norėtumėte?'] },
    ],
  });
});

test('two talks can follow each other, and a heading ends the last one', () => {
  const found = read(`Practice 1\n${TALK}\n${TALK}\nLesson 2:\nbrolis = brother`);
  expect(found.map(({ line }) => line?.kind)).toEqual(['talk', 'talk', 'word']);
  expect(found[2]?.place).toEqual({ lesson: 2, isPractice: false });
});

test('after an empty line, a phrase with a colon isn’t something that someone says in the talk', () => {
  const [first = '', ...rest] = TALK.split('\n  question');
  const inParts = [first, ...rest].join('\n\n  question');
  const found = read(
    `Practice 1\n${inParts}\n\nONA: Ačiū! = Thanks!\n\nSusitinkame 3:30. = We’re meeting at 3:30.`,
  );
  expect(found).toMatchObject([
    { line: { turns: [{}, {}, { who: 'ONA', lt: 'Ačiū!' }], questions: [{}, {}] } },
    { line: { kind: 'phrase', lt: 'Susitinkame 3:30.', en: 'We’re meeting at 3:30.' } },
  ]);
});

test('a name that is wrong stays in its talk, so that it can be corrected', () => {
  const [found, ...others] = read(`Practice 1\n${TALK.replace('  Ona:', '  Onna:')}`);
  expect(found).toMatchObject({ line: { turns: [{ who: 'The waiter' }, { who: 'Onna' }] } });
  expect(others).toEqual([]);
});

test.each([
  ['person: Ona', 'A person needs a name and a voice'],
  ['question: What does Ona want?', 'A question needs its answer'],
  ['reply to: the waiter', 'needs the number of a line'],
  ['wrong: Tea', 'has to stand under “question:”'],
  ['Ona: Labas!', '“Ona:” needs the Lithuanian'],
  [`Ona: ${'a'.repeat(201)} = Hello`, 'longer than 200 letters'],
  [`reply to: 1\nwrong: ${'a'.repeat(150)} = ${'a'.repeat(150)}`, 'longer than 200 letters'],
  ['reply to: 1\nwrong:', 'nothing after “wrong:”'],
])('a talk with “%s” says what is missing', (own, why) => {
  expect(linesOf(`Practice 1\nTalk: Hello\n${own}`)).toEqual([expect.stringContaining(why)]);
});

test('a talk doesn’t go into a lesson', () => {
  expect(linesOf(TALK)).toEqual(['A talk only goes into Practice.']);
});

test('a word is replaced in the lines and the wrong replies of a talk, not in its English', () => {
  const talk = (word: string, capital: string) =>
    `Ona: ${capital}! = Ačiu!
question: Is it ačiu? = Yes
wrong: No, ačiu
reply to: 1
wrong: Ne, ${word}.
question: And now? = Ačiu
wrong: Not ačiu`;
  expect(replaceInList(talk('ačiu', 'Ačiu'), 'ačiu', 'ačiū')).toBe(talk('ačiū', 'Ačiū'));
});

test('the names in a talk stay, also when the word is one', () => {
  const list = (word: string) => `person: Ona, rima
Ona: Aš esu ${word}. = I’m Ona.
Čia: ${word}. = Here: Ona.`;
  expect(replaceInList(list('Ona'), 'Ona', 'Onutė')).toBe(list('Onutė'));
});

test.each(['\t', '-\t', '  '])(
  'a line can start with tabs or spaces when a word is replaced: %j',
  (start) => {
    const list = (word: string) =>
      ['person: Ona, rima', `Ona:\t${word}! = ačiu`, `${word} = ačiu`, `${word}\tačiu\t`, `also: ${word}`]
        .map((line) => start + line)
        .join('\r\n');
    expect(replaceInList(list('ačiu'), 'ačiu', 'ačiū')).toBe(list('ačiū'));
  },
);
