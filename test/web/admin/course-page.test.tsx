import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import type { AdminLine, HardLine, SavedCheck } from '@/api/admin';
import { line, noAnswers, noChanges, ONA, saved, silent, topic } from './lines';

const LETTERS = { ...topic('raides', 'Raidės', 'Letters'), lessons: [['suo']] };
const FOOD = {
  ...topic('maistas', 'Ką aš mėgstu valgyti?', 'What do I like to eat?'),
  grammar: 'mėgstu + accusative',
  lessons: [['duona', 'suo'], ['ledai']],
  practice: [['ledus'], []],
};
const WEATHER = { ...topic('orai', 'Orai', 'The weather', 2), problems: ['lesson 2 is empty'] };

const DOG = line('suo', 'šuo', 'dog', 'raides');
const BREAD = line('duona', 'duona', 'bread', 'maistas');
const LIKE = line('ledus', 'Aš mėgstu ledus.', 'I like ice cream.', 'maistas');
const ICE = line('ledai', 'ledai', 'ice cream', 'maistas');
const SPARE = line('zuikis', 'zuikis', 'bunny', 'maistas');

async function open(
  path = '/admin/course',
  {
    lines = [DOG, BREAD, LIKE, ICE, SPARE],
    topics = [LETTERS, FOOD, WEATHER],
    checks = [] as SavedCheck[],
    wide = true,
    tries = null as HardLine[] | null,
  } = {},
) {
  const answers: Record<string, unknown> = {
    '/api/admin/me': {
      learner: ONA,
      name: 'Ona',
      role: 'editor',
      rights: ['check-lines', 'edit-course', ...(tries ? ['see-insights'] : [])],
    },
    '/api/admin/lines': { topics, lines, editing: 'on' },
    '/api/admin/checks': checks,
    '/api/admin/insights/lines': tries,
    '/api/admin/answers': noAnswers,
    '/api/admin/changes': noChanges,
  };
  vi.stubGlobal('fetch', async ({ url }: Request) => Response.json(answers[new URL(url).pathname]));
  const page = await renderAt(path, { wide, account: fakeAccount(null).service });
  await screen.findByRole('heading', { name: 'Course' });
  return page;
}

const part = (name: string) => within(screen.getByRole('region', { name }));
const rowsOf = (name: string) =>
  part(name)
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.children].map((cell) => cell.textContent).join(' | '));
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

test('a topic has its lessons, its Practice sentences, and the lines that are in neither', async () => {
  await open('/admin/course?topic=maistas');

  expect(screen.getByRole('heading', { name: 'Ką aš mėgstu valgyti?' })).toBeInTheDocument();
  expect(screen.getByText('What do I like to eat? Teaches: mėgstu + accusative.')).toBeInTheDocument();
  expect(rowsOf('Lesson 1')).toEqual(['duona | bread | To check', 'šuo | dog | To check']);
  expect(part('Lesson 1').getByText('2 lines, 1 from Raidės')).toBeInTheDocument();
  expect(rowsOf('Practice 1')).toEqual(['Aš mėgstu ledus. | I like ice cream. | To check']);
  expect(rowsOf('Lesson 2')).toEqual(['ledai | ice cream | To check']);
  expect(rowsOf('In no lesson')).toEqual(['zuikis | bunny | To check']);
});

test('sentences after a lesson that isn’t there can still be seen', async () => {
  const lost = { ...FOOD, lessons: [['duona']], practice: [[], ['ledus']] };
  await open('/admin/course?topic=maistas', { topics: [LETTERS, lost] });
  expect(rowsOf('Practice 2')).toEqual(['Aš mėgstu ledus. | I like ice cream. | To check']);
});

test('a course without topics still has the menu', async () => {
  await open('/admin/course', { topics: [], lines: [], wide: false });
  expect(screen.getByText('The course has no topics yet.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument();
});

test('a level leads to its first topic, which says what stops the release', async () => {
  await open();
  const topics = within(screen.getByRole('navigation', { name: 'Topics of level 1' }));
  expect(topics.getAllByRole('link').map(({ textContent }) => textContent)).toEqual([
    'RaidėsLetters',
    'Ką aš mėgstu valgyti?What do I like to eat?',
  ]);

  await userEvent.click(screen.getByRole('link', { name: 'Level 2' }));

  expect(await screen.findByRole('heading', { name: 'Orai' })).toBeInTheDocument();
  expect(screen.getByText('This stops the next release: lesson 2 is empty.')).toBeInTheDocument();
  expect(screen.getByText('It has no lines yet.')).toBeInTheDocument();
});

test('each line says what someone has to know about it', async () => {
  const lines: AdminLine[] = [
    DOG,
    { ...BREAD, change: 'changed', isHeld: true, problems: ['not in the dictionary: duonna'] },
    { ...silent(LIKE), change: 'new' },
    { ...ICE, isOut: true, change: 'taken-out' },
    SPARE,
  ];
  const checks = [
    saved('1', 'zuikis', 'text', { hash: 'text-zuikis' }),
    saved('2', 'zuikis', 'sound', { hash: 'sound-zuikis' }),
  ];
  await open('/admin/course?topic=maistas', { lines, checks });

  expect(rowsOf('Lesson 1')[0]).toBe('duona | bread | ProblemNot ready yetChanged');
  expect(rowsOf('Practice 1')).toEqual(['Aš mėgstu ledus. | I like ice cream. | No soundNew']);
  expect(rowsOf('Lesson 2')).toEqual(['ledai | ice cream | Taken out']);
  expect(rowsOf('In no lesson')).toEqual(['zuikis | bunny | Checked']);
  expect(screen.getByText('4 lines in 3 topics.')).toBeInTheDocument();
});

test('someone who may see it gets how often the first try is right', async () => {
  const tried = (exercise: HardLine['exercise'], firstTries: number, percentRight: number): HardLine => ({
    ...{ id: LIKE.id, lt: LIKE.lt, en: LIKE.en, topic: 'Maistas', level: 1, mistake: null },
    ...{ exercise, firstTries, percentRight },
  });
  await open('/admin/course?topic=maistas', { tries: [tried('typing', 30, 40), tried('meaning', 10, 80)] });
  const row = (await screen.findByText('50%')).closest('tr');
  expect(row).toHaveTextContent('Aš mėgstu ledus.');
  expect(screen.getAllByText('Too few answers').length).toBeGreaterThan(0);
});

test('words are found in every topic, without their marks, in English and by id', async () => {
  await open();
  const field = screen.getByRole('searchbox', { name: 'Find a line' });

  await userEvent.type(field, 'megst');
  expect(await screen.findByText('1 line')).toBeInTheDocument();
  expect(rowsOf('Ką aš mėgstu valgyti?')).toEqual(['Aš mėgstu ledus. | I like ice cream. | To check']);

  await userEvent.clear(field);
  await userEvent.type(field, 'do');
  expect(await screen.findByRole('region', { name: 'Raidės' })).toBeInTheDocument();
  await userEvent.clear(field);
  await userEvent.type(field, 'edai');
  expect(rowsOf('Ką aš mėgstu valgyti?')).toEqual(['ledai | ice cream | To check']);
  await userEvent.type(field, ' nothing');
  expect(await screen.findByText('No line fits that.')).toBeInTheDocument();
});

test.each([
  ['Problems', 'duona'],
  ['No sound', 'Aš mėgstu ledus.'],
  ['Changed', 'ledai'],
])('“%s” shows only those', async (name, text) => {
  const lines: AdminLine[] = [
    DOG,
    { ...BREAD, problems: ['bad'] },
    silent(LIKE),
    { ...ICE, isOut: true, change: 'taken-out', recording: null },
  ];
  await open('/admin/course', { lines });
  await press(name);
  expect(screen.getByText('1 line')).toBeInTheDocument();
  expect(screen.getByRole('rowheader', { name: text })).toBeInTheDocument();
});

test('on a phone, the topic is a list to choose from', async () => {
  await open('/admin/course', { wide: false });
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Topic' }), 'maistas');
  expect(await screen.findByRole('heading', { name: 'Ką aš mėgstu valgyti?' })).toBeInTheDocument();
  expect(rowsOf('Lesson 2')).toEqual(['ledaiice cream | To check']);
});
