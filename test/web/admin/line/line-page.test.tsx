import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { DrillRule, HardLine, LinePreview, LineToEdit, WrittenLine } from '@/api/admin';
import { line as listed, noAnswers, noChanges, ONA, topic } from '../lines';

type Phrase = Extract<WrittenLine, { kind: 'phrase' }>;
const WRITTEN: Phrase = {
  kind: 'phrase',
  lt: 'Aš mėgstu ledus.',
  en: 'I like ice cream.',
  alternatives: ['Mėgstu ledus.'],
  decoys: ['ledai', 'nori'],
};
const TALK: Extract<WrittenLine, { kind: 'talk' }> = {
  ...{ kind: 'talk', en: 'At the café' },
  people: [
    { name: 'Ona', voice: 'rima' },
    { name: 'Jonas', voice: 'zilvinas' },
  ],
  turns: [
    { who: 'Ona', lt: 'Labas. Ko nori?', en: 'Hi. What do you want?' },
    { who: 'Jonas', lt: 'Arbatos.', en: 'Some tea.' },
  ],
  questions: [
    { replyTo: null, question: 'What does Jonas want?', answer: 'Tea', wrong: ['Milk', 'Coffee'] },
    { replyTo: 1, question: null, answer: null, wrong: ['Ačiū.', 'Labas.'] },
  ],
};
const RULES: DrillRule[] = [
  { name: 'be', reason: 'be (without) takes the genitive', forms: ['gen'] },
  { name: 'su', reason: 'su (with) takes the instrumental', forms: ['ins'] },
];
const FRAME: WrittenLine = {
  ...{ kind: 'frame', frame: 'Kava be {cukrus:gen}.', rule: 'be' },
  ...{ avoid: [], en: 'Coffee without sugar.' },
};
const FINISHED: LinePreview['finished'] = {
  ...{ kind: 'drill', id: 'ledus', lt: 'Kava be cukr[aus].', en: 'Coffee without sugar.' },
  ...{ form: 'genitive', use: 'be', syllables: null },
  options: [
    { text: 'us', name: 'nominative' },
    { text: 'aus', name: 'genitive' },
    { text: 'ų', name: 'accusative' },
  ],
  tip: 'be (without) takes the genitive: cukrus becomes cukraus.',
};
const asItem = (written: WrittenLine) => ({ id: 'ledus', ...written }) as LinePreview['finished'];

const lineWith = (change: Partial<LineToEdit> = {}, written: WrittenLine = WRITTEN): LineToEdit => ({
  ...{ id: 'ledus', topicId: 'maistas', version: 7, written, isHeld: false, isOut: false },
  ...{ finished: asItem(written), live: asItem(WRITTEN), change: 'none', problems: [], history: [] },
  ...{ usedIn: [{ topicId: 'maistas', lesson: 1, isPractice: false }], editing: 'on' },
  ...change,
});

type Call = { method: string; path: string; body: unknown };
type Answer = { status?: number; json?: unknown };

/** The server of these tests. Each test says what it does with a change. */
const server = {
  line: lineWith(),
  onPreview: (written: WrittenLine): LinePreview | Promise<LinePreview> => ({
    finished: asItem(written),
    problems: [],
  }),
  onChange: (_: Call): Answer | Promise<Answer> => ({ status: 500 }),
};
let calls: Call[] = [];

beforeEach(() => {
  calls = [];
  server.line = lineWith();
  server.onPreview = (written) => ({ finished: asItem(written), problems: [] });
  server.onChange = () => ({ status: 500 });
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

const saves = () => calls.filter(({ method, path }) => method !== 'GET' && !path.endsWith('/preview'));

async function open({
  wide = true,
  rights = ['check-lines', 'edit-course'],
  tries = undefined as HardLine[] | undefined,
} = {}) {
  vi.stubGlobal('fetch', async (request: Request) => {
    const { pathname, search } = new URL(request.url);
    const text = request.method === 'GET' ? '' : await request.text();
    const call = { method: request.method, path: pathname + search, body: text ? JSON.parse(text) : null };
    calls.push(call);
    const reads: Record<string, unknown> = {
      '/api/admin/me': { learner: ONA, name: 'Ona', role: 'editor', rights },
      '/api/admin/lines': {
        topics: [{ ...topic('maistas', 'Ką aš mėgstu valgyti?', 'What do I like?'), lessons: [['ledus']] }],
        lines: [listed('ledus', WRITTEN.lt, WRITTEN.en, 'maistas')],
        editing: 'on',
      },
      '/api/admin/checks': [],
      '/api/admin/rules': RULES,
      '/api/admin/insights/lines': tries,
      '/api/admin/changes': noChanges,
      '/api/admin/answers': noAnswers,
      '/api/admin/lines/ledus': server.line,
    };
    if (pathname === '/api/admin/lines/preview') return Response.json(await server.onPreview(call.body.line));
    if (request.method === 'GET')
      return Response.json(reads[pathname] ?? null, { status: reads[pathname] ? 200 : 404 });
    const { status = 200, json } = await server.onChange(call);
    return status === 204 ? new Response(null, { status }) : Response.json(json ?? {}, { status });
  });
  const page = await renderAt('/admin/course/line/ledus', { wide, account: fakeAccount(null).service });
  await screen.findAllByRole('textbox', { name: 'English' });
  return page;
}

const field = (name: string | RegExp) => screen.getByRole<HTMLInputElement>('textbox', { name });
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
async function rewrite(name: string | RegExp, text: string) {
  await userEvent.clear(field(name));
  await userEvent.type(field(name), text);
}

test('a change is saved with the version that was on the screen', async () => {
  const after: Phrase = { ...WRITTEN, en: 'I love ice cream.' };
  const history: LineToEdit['history'] = [
    {
      kind: 'changed',
      at: new Date().toISOString(),
      by: 'Ona',
      isWithClaude: false,
      changes: [],
      before: WRITTEN,
    },
  ];
  server.onChange = () => ({ json: lineWith({ version: 8, history }, after) });
  await open();
  expect(screen.getByText(/Phrase in lesson 1\./)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

  await rewrite('English', after.en);
  await press('Save');

  expect(await screen.findByText('Saved. Learners get it with the next release.')).toBeInTheDocument();
  expect(saves()).toEqual([
    { method: 'PUT', path: '/api/admin/lines/ledus', body: { version: 7, line: after, isHeld: false } },
  ]);
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  expect(screen.getByText(/Ona changed it just now\./)).toBeInTheDocument();
});

test('how learners do is there for those who may see it', async () => {
  const text = { id: 'ledus', lt: WRITTEN.lt, en: WRITTEN.en, topic: 'Maistas', level: 1 };
  const tries: HardLine[] = [
    { ...text, exercise: 'typing', firstTries: 62, percentRight: 57, mistake: 'Aš mėgstu ledai.' },
    { ...text, id: 'other', exercise: 'meaning', firstTries: 20, percentRight: 90, mistake: null },
  ];
  await open({ rights: ['check-lines', 'edit-course', 'see-insights'], tries });
  expect(await screen.findByRole('heading', { name: 'First tries right' })).toBeInTheDocument();
  expect(screen.getByText('57%')).toBeInTheDocument();
  expect(screen.getByText('Aš mėgstu ledai.')).toHaveAttribute('lang', 'lt');
  expect(screen.queryByText('90%')).toBeNull();
});

test('a line can be held back, and is ready later', async () => {
  server.onChange = ({ body }) => ({
    json: lineWith({ isHeld: (body as { isHeld: boolean }).isHeld, version: 8 }),
  });
  await open();

  await press('Not ready yet');
  expect(await screen.findByText(/leaves this line as learners have it now/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Not ready yet' })).toBeDisabled();

  await press('Save');
  await screen.findByText(/Learners get it with the next release/);
  expect(saves().map(({ body }) => (body as { isHeld: boolean }).isHeld)).toEqual([true, false]);
});

test('answers and tiles are added and taken away', async () => {
  await open();
  await press('Take away Mėgstu ledus.');
  await press('Add to other right answers');
  await userEvent.type(field('Other right answers: one more'), 'Man patinka ledai.{Enter}');
  await userEvent.type(field('Other right answers: one more'), 'Myliu ledus.');
  // Straight to Save, without Enter.
  await press('Save');

  expect(saves()[0]?.body).toEqual({
    version: 7,
    line: { ...WRITTEN, alternatives: ['Man patinka ledai.', 'Myliu ledus.'] },
    isHeld: false,
  });
  expect(await screen.findByRole('alert')).toHaveTextContent('nothing was saved. Try again.');
  expect(screen.getByRole('button', { name: 'Take away Myliu ledus.' })).toBeInTheDocument();
});

test('a Lithuanian letter goes where the cursor is', async () => {
  await open();
  await rewrite('Lithuanian', 'As');
  field('Lithuanian').setSelectionRange(1, 2);
  await press('š');
  expect(field('Lithuanian')).toHaveValue('Aš');

  await press('Add to wrong tiles');
  await press('ž');
  expect(field('Wrong tiles: one more')).toHaveValue('ž');
});

test('a word that the dictionary doesn’t know can be replaced', async () => {
  server.onPreview = (written) => ({
    finished: asItem(written),
    problems: (written as Phrase).lt.includes('megstu')
      ? [{ message: 'not in the dictionary: megstu', unknownWord: 'megstu', suggestions: ['mėgstu'] }]
      : [],
  });
  await open();
  await rewrite('Lithuanian', 'Aš megstu ledus.');

  await userEvent.click(await screen.findByRole('button', { name: 'Use mėgstu' }));

  expect(field('Lithuanian')).toHaveValue('Aš mėgstu ledus.');
  await waitFor(() => expect(screen.queryByText(/The dictionary doesn’t know/)).not.toBeInTheDocument());
});

test('a word that is right is given to the dictionary', async () => {
  const problems = [{ message: 'not in the dictionary: Brzukas', unknownWord: 'Brzukas', suggestions: [] }];
  server.line = lineWith({ problems });
  server.onChange = () => {
    server.line = lineWith();
    return { status: 204 };
  };
  await open();
  await press('The word is right');

  expect(await screen.findByText('The dictionary has “Brzukas” now.')).toBeInTheDocument();
  expect(saves()).toEqual([{ method: 'POST', path: '/api/admin/words', body: { word: 'Brzukas' } }]);
  await waitFor(() => expect(screen.queryByText(/The dictionary doesn’t know/)).not.toBeInTheDocument());
});

test('when Claude was first, it says so and not whose Claude it was', async () => {
  const change = { kind: 'changed' as const, at: new Date().toISOString(), by: 'Ona', isWithClaude: true };
  const theirs = lineWith({ version: 9, history: [{ ...change, changes: [], before: WRITTEN }] });
  server.onChange = () => ({ status: 409, json: { isEditingOff: false, line: theirs } });
  await open();
  await rewrite('English', 'I love ice cream.');
  await press('Save');

  const dialog = within(await screen.findByRole('dialog', { name: 'Claude changed this line too' }));
  await userEvent.click(dialog.getByRole('button', { name: 'Go on with Claude’s' }));
  expect(await screen.findByText(/Ona changed it with Claude just now\./)).toBeInTheDocument();
});

test('when someone else was first, both texts are there to choose from', async () => {
  const jonas: LineToEdit['history'][number] = {
    kind: 'changed',
    at: new Date().toISOString(),
    by: 'Jonas',
    isWithClaude: false,
    changes: [],
    before: WRITTEN,
  };
  const theirs = lineWith(
    {
      version: 9,
      history: [jonas],
    },
    { ...WRITTEN, lt: 'Aš labai mėgstu ledus.' },
  );
  const mine: Phrase = { ...WRITTEN, en: 'I love ice cream.' };
  server.onChange = ({ body }) =>
    (body as { version: number }).version === 9
      ? { json: lineWith({ version: 10 }, mine) }
      : { status: 409, json: { isEditingOff: false, line: theirs } };
  await open();
  await rewrite('English', mine.en);
  await press('Save');

  const dialog = within(await screen.findByRole('dialog', { name: 'Jonas changed this line too' }));
  expect(dialog.getByText('Aš labai mėgstu ledus.')).toBeInTheDocument();
  expect(dialog.getByText('English: I love ice cream.')).toBeInTheDocument();
  await press('Save mine instead');

  expect(await screen.findByText(/^Saved\./)).toBeInTheDocument();
  expect(saves().map(({ body }) => (body as { version: number }).version)).toEqual([7, 9]);
  expect(field('English')).toHaveValue(mine.en);
});

/** Someone else saved version 9 first, and what's asked for that version works. */
const jonasWasFirst = ({ body, path }: Call): Answer => {
  const asked = (body as { version?: number } | null)?.version ?? Number(/version=(\d+)/.exec(path)?.[1]);
  return asked === 9
    ? { json: lineWith({ version: 10 }) }
    : { status: 409, json: { isEditingOff: false, line: lineWith({ version: 9 }) } };
};

test('doing it anyway asks for the same thing again', async () => {
  server.onChange = jonasWasFirst;
  await open();
  await press('Not ready yet');
  await userEvent.click(await screen.findByRole('button', { name: 'Save mine instead' }));
  await screen.findByText(/^Saved\./);
  expect(saves().map(({ body }) => (body as { isHeld: boolean }).isHeld)).toEqual([true, true]);
});

test('taking out a line that someone else changed can still be done', async () => {
  server.onChange = jonasWasFirst;
  await open();
  await press('Take it out of the course');
  await userEvent.click(await screen.findByRole('button', { name: 'Take it out anyway' }));
  await screen.findByText(/^It’s out of the course\./);
  expect(saves().map(({ method, path }) => `${method} ${path}`)).toEqual([
    'DELETE /api/admin/lines/ledus?version=7',
    'DELETE /api/admin/lines/ledus?version=9',
  ]);
});

test('taking out a line doesn’t hide that an older text is on the screen', async () => {
  await open();
  await rewrite('English', 'I love ice cream.');
  cleanup();
  calls = [];
  server.line = lineWith({ version: 8 }, { ...WRITTEN, lt: 'Aš labai mėgstu ledus.' });
  server.onChange = ({ method }) => ({ json: lineWith({ isOut: method === 'DELETE', version: 9 }) });
  await open();
  await press('Take it out of the course');
  await screen.findByText('This line is out of the course.');
  await press('Save');
  expect(saves()[1]?.body).toMatchObject({ version: 7 });
});

test('an older text can’t come back while the line is being saved', async () => {
  server.line = lineWith({
    history: [
      {
        ...{ kind: 'changed', at: '2026-12-01T10:00:00Z', by: 'Jonas', isWithClaude: false, before: WRITTEN },
        changes: [{ field: 'english', before: 'x', after: WRITTEN.en }],
      },
    ],
  });
  let finish = (_: Answer) => {};
  server.onChange = () => new Promise<Answer>((done) => (finish = done));
  await open();
  await press('Not ready yet');
  await press('History of this line');
  expect(screen.getByRole('button', { name: 'Use the text from before' })).toBeDisabled();
  finish({ json: server.line });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Use the text from before' })).toBeEnabled());
});

test('the browser asks before a tab with something unsaved closes', async () => {
  await open();
  const isStopped = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  expect(isStopped()).toBe(false);
  await rewrite('English', 'I love ice cream.');
  expect(isStopped()).toBe(true);
  await press('Go back to the saved text');
  expect(isStopped()).toBe(false);
});

test('a new answer is kept from its first letter', async () => {
  await open();
  await press('Add to wrong tiles');
  await userEvent.type(field('Wrong tiles: one more'), 'noriu');
  cleanup();
  await open();
  expect(screen.getByRole('button', { name: 'Take away noriu' })).toBeInTheDocument();
});

test('going on with the other text leaves nothing unsaved', async () => {
  server.onChange = () => ({
    status: 409,
    json: {
      isEditingOff: false,
      line: lineWith({ version: 9 }, { ...WRITTEN, en: 'I really like ice cream.' }),
    },
  });
  await open();
  await rewrite('English', 'I love ice cream.');
  await press('Save');
  await userEvent.click(await screen.findByRole('button', { name: 'Go on with the other one' }));

  expect(field('English')).toHaveValue('I really like ice cream.');
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
});

test('a line is taken out and brought back', async () => {
  server.onChange = ({ method }) => ({ json: lineWith({ isOut: method === 'DELETE', version: 8 }) });
  await open();
  await press('Take it out of the course');
  expect(await screen.findByText('This line is out of the course.')).toBeInTheDocument();
  await press('Bring it back into the course');
  expect(await screen.findByText('It’s back in the course.')).toBeInTheDocument();
  expect(saves().map(({ method, path }) => `${method} ${path}`)).toEqual([
    'DELETE /api/admin/lines/ledus?version=7',
    'POST /api/admin/lines/ledus/restore?version=8',
  ]);
});

test('an older text comes back into the fields', async () => {
  const before = { ...WRITTEN, en: 'I like icecream.' };
  server.line = lineWith({
    history: [
      {
        ...{ kind: 'changed', at: '2026-12-01T10:00:00Z', by: null, isWithClaude: false, before },
        changes: [{ field: 'english', before: before.en, after: WRITTEN.en }],
      },
    ],
  });
  await open();
  await press('History of this line');
  expect(screen.getByRole('dialog')).toHaveTextContent('Someone who left changed it on 1 December');
  await press('Use the text from before');

  expect(field('English')).toHaveValue('I like icecream.');
  await press('Go back to the saved text');
  expect(field('English')).toHaveValue(WRITTEN.en);
});

test('what wasn’t saved is still there after signing in again', async () => {
  await open();
  await rewrite('English', 'I love ice cream.');
  cleanup();
  server.line = lineWith({ version: 8 });
  server.onChange = () => ({ json: lineWith({ version: 9 }) });
  await open();

  expect(field('English')).toHaveValue('I love ice cream.');
  await press('Save');
  // With the old version, so that the server can say that someone else changed it.
  expect(saves()[0]?.body).toMatchObject({ version: 7 });
});

test('nothing can be changed while the course comes from the files', async () => {
  server.line = lineWith({ editing: 'off' });
  await open({ wide: false });
  expect(screen.getByText(/The course still comes from the files/)).toBeInTheDocument();
  expect(field('English')).toHaveAttribute('readonly');
  expect(screen.getByRole('button', { name: 'Not ready yet' })).toBeDisabled();
  expect(screen.queryByRole('button', { name: /Take it out|Add to/ })).not.toBeInTheDocument();
});

test('the exercises can be tried with a text that isn’t saved', async () => {
  await open();
  await rewrite('Lithuanian', 'Myliu ledus.');
  await waitFor(() => expect(screen.getByRole('button', { name: /^myliu/ })).toBeInTheDocument());
  await userEvent.click(screen.getByRole('button', { name: /^ledus/ }));
  await userEvent.click(screen.getByRole('button', { name: /^myliu/ }));
  await press('Check it');
  expect(screen.getByText('Wrong')).toBeInTheDocument();
  await press('Again');

  await press('Typing');
  await userEvent.type(field('Your answer'), 'myliu ledus{Enter}');
  expect(screen.getByText('Right')).toBeInTheDocument();
  expect(saves()).toEqual([]);
});

test('an unknown line isn’t found', async () => {
  const { go } = await open();
  await go('/admin/course/line/nothing');
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
});

test('a drill shows what the rules make of it, and an ending can be left out', async () => {
  server.line = lineWith({ finished: FINISHED }, FRAME);
  server.onPreview = () => ({ finished: FINISHED, problems: [] });
  await open();

  const items = screen.getAllByRole('listitem').map(({ textContent }) => textContent);
  expect(items).toEqual(['cukrausgenitiveRight', 'cukrusnominative', 'cukrųaccusative']);
  expect(screen.getByText(/cukrus becomes cukraus/)).toBeInTheDocument();

  await press('Leave out the nominative');
  expect(screen.getByRole('button', { name: 'Put back the nominative' })).toBeInTheDocument();
  await press('Save');
  expect(saves()[0]?.body).toMatchObject({ line: { ...FRAME, avoid: ['nom'] } });
});

test('the parts of a drill become its sentence with the gap', async () => {
  server.line = lineWith({ finished: FINISHED }, FRAME);
  server.onPreview = () => ({
    finished: null,
    problems: [{ message: 'needs su before the gap', unknownWord: null, suggestions: [] }],
  });
  await open();
  await userEvent.clear(field('Before the gap'));
  await userEvent.type(field('Before the gap'), 'Aš geriu kavą su ');
  await rewrite('The word', 'pi}enas');
  await userEvent.type(field('After it'), ' Skanu');
  await screen.findByRole('option', { name: 'su: su (with) takes the instrumental' });
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Rule' }), 'su');

  expect(screen.getByRole('combobox', { name: 'Form' })).toHaveValue('ins');
  expect(await screen.findByText('Needs su before the gap')).toBeInTheDocument();
  expect(screen.getByText('There’s nothing to show until its problem is solved.')).toBeInTheDocument();
  await press('Not ready yet');
  expect(saves()[0]?.body).toMatchObject({
    line: { frame: 'Aš geriu kavą su {pienas:ins}. Skanu', rule: 'su' },
    isHeld: true,
  });
});

test('a drill can say which part of its word is louder', async () => {
  server.line = lineWith({ finished: FINISHED }, FRAME);
  await open();
  await userEvent.type(
    screen.getByRole('textbox', { name: /^Syllables of the word with the gap/ }),
    'cuk-RAUS',
  );
  await press('Save');
  await waitFor(() => expect(saves()).toHaveLength(1));
  expect(saves()[0]?.body).toMatchObject({ line: { ...FRAME, syllables: 'cuk-RAUS' } });
});

test('a drill can’t get longer than the server takes, all of it together', async () => {
  server.line = lineWith({ finished: FINISHED }, FRAME);
  await open();
  await userEvent.click(field('Before the gap'));
  await userEvent.paste(` ${'a'.repeat(170)}`);
  await userEvent.click(field('After it'));
  await userEvent.paste('b'.repeat(50));
  expect(field('After it')).toHaveValue('.');
});

test('an ending can only be left out once the rules have answered', async () => {
  server.line = lineWith({ finished: FINISHED }, FRAME);
  let answer = (_: LinePreview) => {};
  server.onPreview = () => new Promise<LinePreview>((done) => (answer = done));
  await open();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Form' }), 'acc');
  expect(screen.getByRole('button', { name: 'Leave out the accusative' })).toBeDisabled();
  await new Promise((done) => setTimeout(done, 450));
  answer({ finished: FINISHED, problems: [] });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Leave out the nominative' })).toBeEnabled());
});

test('a word can start the sentence of a drill', async () => {
  server.line = lineWith({ finished: FINISHED }, FRAME);
  await open();
  await userEvent.clear(field('Before the gap'));
  await press('Save');
  expect(saves()[0]?.body).toMatchObject({ line: { frame: '{^cukrus:gen}.' } });
});

test('a drill that was written by hand has its own choices', async () => {
  const hand: WrittenLine = {
    ...{ kind: 'drill', lt: '[š]uo', en: 'dog', tip: 'š is like sh.' },
    options: [
      { text: 'š', name: null },
      { text: 's', name: 'plain' },
    ],
  };
  server.line = lineWith(
    { finished: { id: 'ledus', ...hand, form: null, use: null, syllables: null } },
    hand,
  );
  await open();
  expect(screen.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
    'šuoRight',
    'suoplain',
  ]);

  await press('Add a choice');
  await userEvent.type(field('Choice 3'), 'ž');
  await press('Take away choice 2');
  await press('Save');
  expect(saves()[0]?.body).toMatchObject({
    line: {
      options: [
        { text: 'š', name: null },
        { text: 'ž', name: null },
      ],
    },
  });
});

test('a wrong tile that the sentence has itself is pointed out', async () => {
  await open();
  await press('Add to wrong tiles');
  await userEvent.type(field('Wrong tiles: one more'), 'ledus{Enter}');
  expect(screen.getByText(/ledus is in the sentence/)).toBeInTheDocument();
});

test('going back to the saved talk also takes away a name that couldn’t be used', async () => {
  server.line = lineWith({}, TALK);
  await open();
  await rewrite('The first person', 'Jonas');
  expect(screen.getByText(/Both can’t have the same name/)).toBeInTheDocument();
  await press('Go back to the saved text');

  expect(field('The first person')).toHaveValue('Ona');
  expect(screen.queryByText(/Both can’t have the same name/)).not.toBeInTheDocument();
});

test('two versions of a talk show where each of its lines ends', async () => {
  const moved = ['Labas.', 'Ko nori? Arbatos.'];
  const theirs = { ...TALK, turns: TALK.turns.map((turn, at) => ({ ...turn, lt: moved[at] ?? '' })) };
  server.line = lineWith({}, TALK);
  server.onChange = () => ({
    status: 409,
    json: { isEditingOff: false, line: lineWith({ version: 9 }, theirs) },
  });
  await open();
  await rewrite(/^What it’s called/, 'In the café');
  await press('Save');

  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByText('Labas. Ko nori? / Arbatos.')).toBeInTheDocument();
  expect(dialog.getByText('Labas. / Ko nori? Arbatos.')).toBeInTheDocument();
});
