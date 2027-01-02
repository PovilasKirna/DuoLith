import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { lithuanianOf } from '@/admin/line/written';
import type { LineInList, PreviewInList } from '@/api/admin';
import { noChanges, ONA, topic } from '../lines';

const FAMILY = { ...topic('seima', 'Šeima', 'Family'), lessons: [['mama'], []], state: 'waiting' as const };
const LIST = 'mama = mother\nbrolis = brother\nPractice 2\nMano brrolis. = My brother.';

let server: {
  lessons: string[][];
  tried: LineInList[][];
  added: LineInList[][];
  allowed: string[];
  answer: { status: number; json: unknown };
  preview: number;
};
beforeEach(() => {
  server = {
    lessons: FAMILY.lessons,
    ...{ tried: [], added: [], allowed: [], preview: 200 },
    answer: { status: 200, json: { number: 2 } },
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

const find = ({ line }: LineInList, at: number, all: LineInList[]): PreviewInList => ({
  isNew:
    lithuanianOf(line) !== 'mama' &&
    all.findIndex((other) => lithuanianOf(other.line) === lithuanianOf(line)) === at,
  problems:
    lithuanianOf(line).includes('brrolis') && !server.allowed.includes('brrolis')
      ? [{ message: 'not in the dictionary: brrolis', unknownWord: 'brrolis', suggestions: ['brolis'] }]
      : [],
});

async function open(path = '/admin/course/add-many?topic=seima') {
  vi.stubGlobal('fetch', async (request: Request) => {
    const { pathname } = new URL(request.url);
    if (request.method === 'POST') {
      const body = await request.json();
      if (pathname.endsWith('/preview')) {
        server.tried.push(body.lines);
        return Response.json(body.lines.map(find), { status: server.preview });
      }
      if (pathname === '/api/admin/words') {
        server.allowed.push(body.word);
        return new Response(null, { status: 204 });
      }
      server.added.push(body.lines);
      return Response.json(server.answer.json, { status: server.answer.status });
    }
    const answers: Record<string, unknown> = {
      '/api/admin/me': {
        ...{ learner: ONA, name: 'Ona', role: 'editor' },
        rights: ['check-lines', 'edit-course'],
      },
      '/api/admin/lines': { topics: [{ ...FAMILY, lessons: server.lessons }], lines: [], editing: 'on' },
      '/api/admin/rules': [{ name: 'turėti', reason: 'after turėti', forms: ['acc'] }],
      '/api/admin/checks': [],
      '/api/admin/changes': noChanges,
    };
    return Response.json(answers[pathname]);
  });
  const page = await renderAt(path, { wide: true, account: fakeAccount(null).service });
  await screen.findByRole('heading', { level: 1 });
  return page;
}

const list = () => screen.getByRole('textbox', { name: 'The list' });
async function paste(text: string) {
  await userEvent.clear(list());
  await userEvent.click(list());
  await userEvent.paste(text);
}
const part = async (name: string) => within(await screen.findByRole('region', { name }));

test('a list says what it was read as, and goes in as a whole', async () => {
  const { path } = await open('/admin/course?topic=seima');
  await userEvent.click(await screen.findByRole('link', { name: 'Add many' }));
  expect(await screen.findByRole('button', { name: 'Add them' })).toBeDisabled();
  await paste(LIST);

  expect(await screen.findByRole('button', { name: 'Add 2 lines' })).toBeEnabled();
  const [mother, brother] = (await part('Lesson 1')).getAllByRole('listitem');
  expect(mother).toHaveTextContent('mamamotherThere already');
  expect(brother).toHaveTextContent('brolisbrotherWord');
  expect((await part('Practice 2')).getByRole('listitem')).toHaveTextContent(
    'Mano brrolis.My brother.Not in the dictionary: brrolisPhrase',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Add 2 lines' }));

  expect(await screen.findByRole('heading', { name: 'Šeima' })).toBeInTheDocument();
  expect(path()).toBe('/admin/course');
  expect(server.added).toEqual([
    [
      { lesson: 1, isPractice: false, line: { kind: 'word', lt: 'mama', en: 'mother', syllables: null } },
      { lesson: 1, isPractice: false, line: { kind: 'word', lt: 'brolis', en: 'brother', syllables: null } },
      {
        ...{ lesson: 2, isPractice: true },
        line: {
          ...{ kind: 'phrase', lt: 'Mano brrolis.', en: 'My brother.' },
          ...{ alternatives: [], decoys: [] },
        },
      },
    ],
  ]);
  expect(sessionStorage).toHaveLength(0);
});

test('a line that’s in the list twice counts once', async () => {
  await open();
  await paste('brolis = brother\nbrolis = brother');
  expect(await screen.findByRole('button', { name: 'Add one line' })).toBeEnabled();
  const [first, second] = (await part('Lesson 1')).getAllByRole('listitem');
  expect(first).toHaveTextContent('brolisbrotherWord');
  expect(second).toHaveTextContent('brolisbrotherThere already');
});

test('a line that can’t be read has to be solved first', async () => {
  await open();
  await paste('brolis = brother\nsesuo');
  expect(await screen.findByText(/^Line 2 can’t be read/)).toHaveTextContent('It needs the Lithuanian');
  expect(screen.getByRole('button', { name: /^Add/ })).toBeDisabled();
});

test('a word that the dictionary doesn’t know is corrected in the list, or is right', async () => {
  await open();
  await paste(LIST);
  await userEvent.click(await screen.findByRole('button', { name: 'Use brolis' }));
  expect(list()).toHaveValue(LIST.replace('brrolis', 'brolis'));
  await waitFor(() => expect(screen.queryByText(/doesn’t know/)).not.toBeInTheDocument());

  await paste(LIST);
  await userEvent.click(await screen.findByRole('button', { name: 'The word is right' }));
  await waitFor(() => expect(screen.queryByText(/doesn’t know/)).not.toBeInTheDocument(), { timeout: 3000 });
  expect(server.allowed).toEqual(['brrolis']);
});

test('the list waits in the tab, with where it goes', async () => {
  await open();
  await userEvent.selectOptions(screen.getByRole('combobox'), 'In Practice 2');
  await paste('Labas. = Hello.');
  cleanup();
  await open();
  expect(list()).toHaveValue('Labas. = Hello.');
  expect(await part('Practice 2')).toBeTruthy();
});

test('a list that couldn’t be checked or added stays, and says so', async () => {
  server.preview = 500;
  await open();
  await paste('brolis = brother');
  expect(await screen.findByText(/^The list couldn’t be checked/)).toBeInTheDocument();
  for (const [status, json, reason] of [
    [500, {}, 'What’s there already isn’t added twice'],
    [400, {}, 'The server can’t save a list like this'],
    [409, { problem: 'not-possible' }, 'Someone has changed the topic'],
  ] as const) {
    server.answer = { status, json };
    await userEvent.click(screen.getByRole('button', { name: 'Add one line' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(reason));
  }
  expect(list()).toHaveValue('brolis = brother');
  server.answer = { status: 409, json: { problem: 'editing-off' } };
  await userEvent.click(screen.getByRole('button', { name: 'Add one line' }));
  await waitFor(() => expect(list()).toHaveAttribute('readonly'));
});

test('when someone takes a lesson away, the list stays and shows where it can go', async () => {
  await open('/admin/course/add-many?topic=seima');
  await userEvent.selectOptions(screen.getByRole('combobox'), 'At the end of lesson 2');
  server.preview = 404;
  server.lessons = [['mama']];
  await paste('brolis = brother\nLesson 2\nsesuo = sister');

  expect(await screen.findByRole('alert')).toHaveTextContent('Someone has changed the topic');
  expect(await screen.findByText(/This topic has no lesson 2/)).toBeInTheDocument();
  expect(screen.getByRole('combobox')).toHaveValue('lesson-1');
  expect(list()).toHaveValue('brolis = brother\nLesson 2\nsesuo = sister');
});

test('more than 200 lines are too many', async () => {
  await open();
  await paste(Array.from({ length: 201 }, (_, at) => `žodis ${at} = word`).join('\n'));
  expect(await screen.findByRole('alert')).toHaveTextContent('At most 200 lines at once.');
  expect(screen.getByRole('button', { name: /^Add/ })).toBeDisabled();
});

test('a talk in a list is shown by its name, with who says what', async () => {
  await open();
  await paste(`Practice 1
Talk: At the café
  person: Ona, rima
  person: The waiter, zilvinas
  The waiter: Ko norėtumėte? = What would you like?
  Ona: Norėčiau arbatos. = I’d like some tea.
  reply to: 1
  wrong: Labas!
  wrong: Ko norėtumėte?`);

  const practice = await part('Practice 1');
  expect(practice.getByText('At the café')).toBeInTheDocument();
  expect(practice.getByText('Norėčiau arbatos.').closest('p')).toHaveTextContent('Ona: Norėčiau arbatos.');
  expect(practice.getByText('One question')).toBeInTheDocument();
  await userEvent.click(await screen.findByRole('button', { name: 'Add one line' }));
  await waitFor(() => expect(server.added).toHaveLength(1));
  expect(server.added[0]).toMatchObject([
    { lesson: 1, isPractice: true, line: { kind: 'talk', en: 'At the café' } },
  ]);
});
