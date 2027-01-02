import { atTheCafe, gerti, puseKeturiu, suniMatoKate } from '@test/helpers/engine';
import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { AdminLine, LinePreview, NewLine, WrittenLine } from '@/api/admin';
import { line as listed, noChanges, ONA, topic } from '../lines';

const ID = '1p-man-patinka-suris';
const FOOD = {
  ...topic('maistas', 'Ką aš mėgstu valgyti?', 'What do I like to eat?'),
  ...{ lessons: [['ledus'], []], practice: [] },
};

/** The server of these tests. */
const server = {
  editing: 'on',
  lines: [] as AdminLine[],
  status: 200,
  problems: [] as LinePreview['problems'],
  added: [] as NewLine[],
};

beforeEach(() =>
  Object.assign(server, {
    ...{ editing: 'on', status: 200, problems: [], added: [] },
    lines: [listed('ledus', 'Aš mėgstu ledus.', 'I like ice cream.', 'maistas')],
  }),
);
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

const lineOf = (written: WrittenLine) => ({
  ...{ id: ID, topicId: 'maistas', version: 1, written, isHeld: false, isOut: false, live: null },
  ...{ finished: { id: ID, ...written }, change: 'new', editing: 'on', problems: [], history: [] },
  usedIn: [{ topicId: 'maistas', lesson: 2, isPractice: true }],
});

async function open({ path = '/admin/course?topic=maistas', wide = true } = {}) {
  vi.stubGlobal('fetch', async (request: Request) => {
    const { pathname } = new URL(request.url);
    const answer = (json: unknown) => Response.json(json, { status: json ? 200 : 404 });
    if (request.method === 'POST') {
      const body = await request.json();
      if (pathname.endsWith('/preview')) {
        const made = {
          table: { form: 'present', forms: gerti.forms, decoys: ['gerk'] },
          pair: { swapped: suniMatoKate.swapped, question: suniMatoKate.question, tip: suniMatoKate.tip },
          talk: { questions: atTheCafe.questions },
          number: { decoys: puseKeturiu.decoys, question: puseKeturiu.question, tip: puseKeturiu.tip },
        }[body.line.kind as string];
        return answer({ finished: { id: 'new-line', ...body.line, ...made }, problems: server.problems });
      }
      server.added.push(body);
      if (server.status !== 200)
        return Response.json({ isEditingOff: server.status === 409, line: null }, { status: server.status });
      server.lines = [...server.lines, listed(ID, body.line.lt ?? '', body.line.en, 'maistas')];
      return answer(lineOf(body.line));
    }
    const [last] = server.added.slice(-1);
    const reads: Record<string, unknown> = {
      '/api/admin/me': {
        ...{ learner: ONA, name: 'Ona', role: 'editor' },
        rights: ['check-lines', 'edit-course'],
      },
      '/api/admin/lines': {
        topics: [FOOD, topic('orai', 'Orai', 'The weather')],
        ...{ lines: server.lines, editing: server.editing },
      },
      '/api/admin/checks': [],
      '/api/admin/rules': [],
      '/api/admin/changes': noChanges,
      [`/api/admin/lines/${ID}`]: last && lineOf(last.line),
    };
    return answer(reads[pathname]);
  });
  const page = await renderAt(path, { wide, account: fakeAccount(null).service });
  await screen.findByRole('heading', { level: 1 });
  return page;
}
const openForm = async (options = {}) => {
  const page = await open({ path: '/admin/course/add?topic=maistas', ...options });
  await screen.findByRole('textbox', { name: 'English' });
  return page;
};

const field = (name: string | RegExp) => screen.getByRole('textbox', { name });
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
async function write(lt: string, en: string) {
  await userEvent.type(field('Lithuanian'), lt);
  await userEvent.type(field('English'), en);
}

test('a phrase is added to a Practice and opens on its own page', async () => {
  const { path } = await open();
  await userEvent.click(await screen.findByRole('link', { name: 'Add a line' }));
  expect(await screen.findByRole('button', { name: 'Add it' })).toBeDisabled();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Where it goes' }), 'In Practice 2');
  await write('Man patinka sūris.', 'I like cheese.');
  await press('Add it');

  expect(await screen.findByRole('heading', { name: 'Man patinka sūris.' })).toBeInTheDocument();
  expect(path()).toBe(`/admin/course/line/${ID}`);
  expect(server.added).toEqual([
    {
      ...{ topicId: 'maistas', lesson: 2, isPractice: true, isHeld: false },
      line: {
        ...{ kind: 'phrase', lt: 'Man patinka sūris.', en: 'I like cheese.' },
        ...{ alternatives: [], decoys: [] },
      },
    },
  ]);
  expect(sessionStorage).toHaveLength(0);
});

test('another kind of line keeps the words', async () => {
  await openForm();
  await write('sūris', 'cheese');
  await press('Word');
  expect(screen.queryByText('Wrong tiles')).not.toBeInTheDocument();
  await userEvent.type(field(/^Syllables/), 'SŪ-ris');
  await press('Not ready yet');
  await waitFor(() => expect(server.added).toHaveLength(1));
  expect(server.added[0]).toMatchObject({
    ...{ lesson: 1, isPractice: false, isHeld: true },
    line: { kind: 'word', lt: 'sūris', en: 'cheese', syllables: 'SŪ-ris' },
  });
});

test('a pair needs two words with a picture', async () => {
  const word = (id: string, lt: string, en: string) =>
    ({ ...listed(id, lt, en, 'raides'), kind: 'word' }) as AdminLine;
  server.lines.push(
    word('w-suo', 'šuo', 'dog'),
    word('w-aciu', 'ačiū', 'thank you'),
    word('w-kate', 'katė', 'cat'),
  );
  await openForm();
  await press('Who and whom');
  await userEvent.type(field(/^Lithuanian/), '[[Šunį] mato katė.');
  await userEvent.type(field(/^English/), 'The cat [[sees] the dog.');
  expect(screen.getByRole('button', { name: 'Add it' })).toBeDisabled();
  const who = screen.getByRole('combobox', { name: 'Who does it' });
  expect(
    within(who)
      .getAllByRole('option')
      .map((each) => each.textContent),
  ).toEqual(['Choose a word', 'katė (cat)', 'šuo (dog)']);
  await userEvent.selectOptions(who, 'katė (cat)');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Whom it’s done to' }), 'šuo (dog)');
  expect(await screen.findByText('The dog sees the cat.')).toBeInTheDocument();
  await press('Add it');
  await waitFor(() => expect(server.added).toHaveLength(1));
  const texts = { lt: '[Šunį] mato katė.', en: 'The cat [sees] the dog.' };
  expect(server.added[0]?.line).toEqual({ kind: 'pair', ...texts, who: 'w-kate', whom: 'w-suo' });
});

test('a number shows the clocks that learners choose from', async () => {
  await openForm();
  await press('Price, time or number');
  await userEvent.type(field('Lithuanian'), 'Pusė keturių.');
  await userEvent.type(field('English'), 'Half past three.');
  expect(screen.getByRole('button', { name: 'Add it' })).toBeDisabled();
  await userEvent.type(field(/^In digits/), '3:30');
  await waitFor(() =>
    expect(screen.getAllByRole('listitem').map((each) => each.textContent)).toEqual(
      expect.arrayContaining(['3:30Right', '4:30Wrong', '4:00Wrong', '3:00Wrong']),
    ),
  );
  await press('Add it');
  await waitFor(() => expect(server.added).toHaveLength(1));
  const texts = { lt: 'Pusė keturių.', en: 'Half past three.' };
  expect(server.added[0]?.line).toEqual({ kind: 'number', ...texts, shows: '3:30' });
});

test('a table needs a verb and a time, and shows the forms that the rules make', async () => {
  await openForm();
  await press('Table of a verb');
  await userEvent.type(field('The verb, as in a dictionary'), 'gerti');
  await userEvent.type(field('English'), 'to drink');
  expect(await screen.findByRole('row', { name: 'mes geriame' })).toBeInTheDocument();
  expect(screen.getByText('gerk')).toBeInTheDocument();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Time' }), 'Past');
  await press('Add it');
  await waitFor(() => expect(server.added).toHaveLength(1));
  expect(server.added[0]?.line).toEqual({ kind: 'table', lt: 'gerti', en: 'to drink', form: 'pst' });
});

test('a talk goes into Practice, with its people, its lines and its questions', async () => {
  await openForm();
  await write('Labas', 'Hello');
  await press('Short talk');
  expect(screen.getByRole('combobox', { name: 'Where it goes' })).toHaveValue('practice-1');
  const title = field(/^What it’s called/);
  expect(title).toHaveValue('');
  await userEvent.type(title, 'At the café');
  const fill = async (group: string, texts: Record<string, string>) => {
    const part = within(screen.getByRole('group', { name: group }));
    for (const [name, text] of Object.entries(texts))
      await userEvent.type(part.getByRole('textbox', { name }), text);
  };

  // On the way to another name, it's the same as the other one for a moment.
  const first = field('The first person');
  await userEvent.clear(first);
  await userEvent.type(first, 'Jonas');
  expect(screen.getByText(/Both can’t have the same name/)).toBeInTheDocument();
  await userEvent.type(first, ' B');
  expect(screen.queryByText(/Both can’t have the same name/)).not.toBeInTheDocument();
  await fill('Line 1', { Lithuanian: 'Ko norėtumėte?', English: 'What would you like?' });
  await fill('Line 2', { Lithuanian: 'Arbatos.', English: 'Some tea.' });
  await fill('Question 1', {
    'Question, in English': 'What is it?',
    ...{ 'Right answer': 'Tea', 'Wrong answer 1': 'Milk', 'Wrong answer 2': 'Coffee' },
  });
  expect(screen.getByRole('button', { name: 'Add it' })).toBeDisabled();
  await fill('Question 2', {
    'Wrong line 1, in Lithuanian': 'Ačiū.',
    'Wrong line 2, in Lithuanian': 'Labas.',
  });

  expect(await screen.findByRole('region', { name: 'What does Ona want?' })).toHaveTextContent(
    'Tea without milk, right',
  );
  await press('Add it');
  await waitFor(() => expect(server.added).toHaveLength(1));
  expect(server.added[0]).toEqual({
    ...{ topicId: 'maistas', lesson: 1, isPractice: true, isHeld: false },
    line: {
      ...{ kind: 'talk', en: 'At the café' },
      people: [
        { name: 'Jonas B', voice: 'rima' },
        { name: 'Jonas', voice: 'zilvinas' },
      ],
      turns: [
        { who: 'Jonas B', lt: 'Ko norėtumėte?', en: 'What would you like?' },
        { who: 'Jonas', lt: 'Arbatos.', en: 'Some tea.' },
      ],
      questions: [
        { replyTo: null, question: 'What is it?', answer: 'Tea', wrong: ['Milk', 'Coffee'] },
        { replyTo: 1, question: '', answer: '', wrong: ['Ačiū.', 'Labas.'] },
      ],
    },
  });
});

test('nothing is lost on the way to a talk and back', async () => {
  await openForm();
  await write('Labas', 'Hello');
  await press('Short talk');
  await userEvent.type(field(/^What it’s called/), 'At home');
  await press('Word');
  expect(field('Lithuanian')).toHaveValue('Labas');
  expect(field('English')).toHaveValue('Hello');
  await press('Short talk');
  expect(field(/^What it’s called/)).toHaveValue('At home');
});

test('nothing is lost on the way to a drill and back', async () => {
  await openForm();
  await write('Mėgstu sūrį.', 'I like cheese.');
  await press('Ending drill');
  await userEvent.type(field('The word'), 'sūris');
  cleanup();
  await openForm();
  expect(field('The word')).toHaveValue('sūris');
  await press('Phrase');
  expect(field('Lithuanian')).toHaveValue('Mėgstu sūrį.');
  await press('Ending drill');
  expect(field('The word')).toHaveValue('sūris');
});

test('a word that can’t be allowed says nothing about the line', async () => {
  server.problems = [{ message: 'not in the dictionary: Rima', unknownWord: 'Rima', suggestions: [] }];
  server.status = 500;
  await openForm();
  await write('Rima', 'Rima');
  await userEvent.click(await screen.findByRole('button', { name: /word is right/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/^That didn’t work\. Try again\.$/);
});

test('a drill needs its word and its rule first', async () => {
  await openForm();
  await press('Ending drill');
  await userEvent.type(field('Before the gap'), 'Mėgstu');
  await userEvent.type(field('English'), 'I like cheese.');
  expect(screen.getByRole('button', { name: 'Add it' })).toBeDisabled();
  await userEvent.type(field('The word'), 'sūris');
  expect(screen.getByRole('button', { name: 'Add it' })).toBeDisabled();
  expect(screen.getByRole('combobox', { name: 'Form' })).toHaveValue('acc');
});

test('its problems are there before it’s added', async () => {
  server.problems = [
    { message: 'not in the dictionary: suris', unknownWord: 'suris', suggestions: ['sūris'] },
  ];
  await openForm({ wide: false });
  await write('suris', 'cheese');
  await userEvent.click(await screen.findByRole('button', { name: 'Use sūris' }));
  expect(field('Lithuanian')).toHaveValue('sūris');
});

test('nothing typed is lost when it can’t be added, or after signing in again', async () => {
  server.status = 500;
  await openForm();
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'Where it goes' }),
    'At the end of lesson 2',
  );
  await write('sūris', 'cheese');
  await press('Add it');
  expect(await screen.findByRole('alert')).toHaveTextContent('the line may be there');
  cleanup();
  await openForm();
  expect(field('Lithuanian')).toHaveValue('sūris');
  expect(screen.getByRole('combobox', { name: 'Where it goes' })).toHaveValue('lesson-2');
});

test('nothing can be added while the course comes from the files', async () => {
  server.editing = 'off';
  await openForm();
  expect(screen.getByText(/The course still comes from the files/)).toBeInTheDocument();
  expect(field('Lithuanian')).toHaveAttribute('readonly');
});

test('a topic without lessons has no place for a line', async () => {
  await open({ path: '/admin/course/add?topic=orai' });
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
});
