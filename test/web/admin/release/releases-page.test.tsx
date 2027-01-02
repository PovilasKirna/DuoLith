import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { AdminLine, CourseChange, CourseChanges, ReleaseSummary } from '@/api/admin';
import { line, ONA, silent, talk, topic } from '../lines';

const changed = (id: string, lt: string, more: Partial<AdminLine> = {}): AdminLine => ({
  ...line(id, lt, `English of ${id}`, 'maistas'),
  ...{ change: 'changed', ...more },
});
const change = (one: AdminLine, changes: CourseChange['changes'] = []): CourseChange => ({
  ...{ line: one, live: one.lt, changes, by: 'Jonas', isGone: false, waits: one.isHeld },
});
const ASK = change(silent(changed('kiek', 'Kiek tai kainuoja?')), [
  { field: 'lithuanian', before: 'Kiek kainuoja?', after: 'Kiek tai kainuoja?' },
]);
const ICE = change(changed('ledus', 'Aš mėgstu ledus.'), [
  { field: 'english', before: 'I love ice cream.', after: 'I like ice cream.' },
  { field: 'alternatives', before: null, after: 'Man patinka ledai.' },
]);
const GONE = change(changed('kortele', 'Ar turite kortelę?', { change: 'taken-out', isOut: true }));
const HELD = change(changed('kaina', 'Kokia kaina?', { change: 'new', isHeld: true }));

const release = (number: number, more: Partial<ReleaseSummary> = {}): ReleaseSummary => ({
  ...{ number, releasedAt: `2025-12-${10 + number}T10:00:00Z`, by: 'Ona', isByServer: false },
  ...{ note: null, changedLines: 1, ...more },
});

const NUMBERS = {
  ...topic('skaiciai', 'Skaičiai', 'Numbers'),
  lessons: [['du'], []],
  state: 'waiting' as const,
};

type Server = {
  changes: CourseChanges;
  releases: ReleaseSummary[];
  sent: { path: string; method: string; body: unknown }[];
  answer: { status: number; json: unknown };
};
let server: Server;

beforeEach(() => {
  server = {
    changes: {
      live: { number: 14, since: '2025-12-28T10:00:00Z' },
      ...{ seen: 'seen-1', isSame: false, topics: [], newWords: [], problems: [], editing: 'on' },
      lines: [ICE, ASK, GONE, HELD],
    },
    releases: [release(14, { note: 'New words' }), release(13, { by: null, isByServer: true }), release(12)],
    sent: [],
    answer: { status: 200, json: { number: 15 } },
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

async function open(rights = ['check-lines', 'edit-course', 'release']) {
  vi.stubGlobal('fetch', async (request: Request) => {
    const { pathname, search } = new URL(request.url);
    if (request.method !== 'GET') {
      const text = await request.text();
      server.sent.push({
        ...{ path: pathname + search, method: request.method, body: text ? JSON.parse(text) : null },
      });
      return Response.json(server.answer.json, { status: server.answer.status });
    }
    const one = server.changes.lines.find((each) => pathname === `/api/admin/lines/${each.line.id}`);
    const answers: Record<string, unknown> = {
      '/api/admin/me': { learner: ONA, name: 'Ona', role: 'admin', rights },
      '/api/admin/lines': {
        topics: [topic('maistas', 'Maistas', 'Food'), NUMBERS],
        ...{ lines: server.changes.lines.map((each) => each.line), editing: 'on' },
      },
      '/api/admin/checks': [],
      '/api/admin/changes': server.changes,
      '/api/admin/releases': server.releases,
    };
    return Response.json(one ? { id: one.line.id, version: 7, written: WRITTEN } : answers[pathname]);
  });
  await renderAt('/admin/releases', { wide: true, account: fakeAccount(null).service });
  await screen.findByRole('heading', { name: 'Releases' });
}
const WRITTEN = { kind: 'word', lt: 'as it is now', en: 'as it is now' };

const rows = () => screen.getAllByRole('listitem').map((row) => row.textContent);
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const releaseIt = () => screen.getByRole('button', { name: 'Release it' });

test('the old text is next to the new one, and what waits is on its own', async () => {
  await open();
  expect(screen.getByText('Version 14, live since 28 December 2025.')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'What changes with version 15' })).toBeInTheDocument();
  expect(screen.getByText('3 changes, 1 waits')).toBeInTheDocument();
  expect(rows().slice(0, 4)).toEqual([
    'Aš mėgstu ledus. Also right: Man patinka ledai.EnglishBefore: I love ice cream.I like ice cream.Phrase in Maistas, by JonasWait',
    'Before: Kiek kainuoja? Kiek tai kainuoja?Phrase in Maistas, by JonasNo soundWait',
    'Before: Ar turite kortelę? Taken outPhrase in Maistas, by JonasBring it back',
    'Kokia kaina?English of kainaPhrase in Maistas, by JonasNewTake it along',
  ]);
  expect(screen.getByText(/^One line has no sound yet\. You can still release\.$/)).toBeInTheDocument();
});

test('a new talk is shown with who says what, and its questions', async () => {
  server.changes.lines = [change({ ...talk, change: 'new' })];
  await open();
  const said = within(screen.getByRole('list', { name: 'The talk' }));
  expect(said.getAllByRole('listitem')).toHaveLength(talk.talk?.turns.length ?? 0);
  for (const { question, answer } of talk.talk?.questions ?? []) {
    const asked = within(screen.getByRole('region', { name: question }));
    expect(asked.getByText(answer)).toHaveTextContent(`${answer}, right`);
  }
});

test('a talk that learners have only shows what changed', async () => {
  const questions = { field: 'questions' as const, before: 'What? Milk', after: 'What? Tea' };
  server.changes.lines = [change({ ...talk, change: 'changed' }, [questions])];
  await open();
  expect(screen.queryByRole('list', { name: 'The talk' })).not.toBeInTheDocument();
  expect(screen.getByText('What? Tea')).toBeInTheDocument();
});

test('a new topic that waits is one row, whatever is in it', async () => {
  const { id, name, translation } = NUMBERS;
  const two = change({ ...changed('du', 'du', { change: 'new', isHeld: true }), topicId: id });
  const three = { ...change({ ...changed('trys', 'trys', { change: 'new' }), topicId: id }), waits: true };
  server.changes = {
    ...server.changes,
    lines: [ICE, two, three],
    topics: [
      { ...{ id, name, translation }, state: 'waiting', changes: [] },
      {
        ...{ id: 'maistas', name: 'Maistas', translation: 'Food and drink', state: 'live' },
        changes: [{ field: 'english', before: 'Food', after: 'Food and drink' }],
      },
    ],
  };
  await open();
  expect(screen.getByText('2 changes, 1 waits')).toBeInTheDocument();
  expect(rows().slice(0, 3)).toEqual([
    'MaistasEnglishBefore: FoodFood and drinkTopic',
    expect.stringMatching(/^Aš mėgstu ledus/),
    'SkaičiaiNumbersTopic: one line isn’t ready yet, and lesson 2 is emptyNew',
  ]);
  expect(screen.getByRole('link', { name: 'Skaičiai' })).toHaveAttribute(
    ...['href', '/admin/course?topic=skaiciai'],
  );
});

test('many lines of a topic that wait are one row, until someone opens it', async () => {
  const held = ['du', 'trys', 'keturi', 'penki'].map((id) =>
    change(changed(id, id, { change: 'new', isHeld: true })),
  );
  server.changes = { ...server.changes, lines: [ICE, ...held] };
  await open();
  expect(screen.getByText('One change, 4 wait')).toBeInTheDocument();
  expect(rows()[1]).toBe('Maistas4 lines aren’t ready yetShow');
  expect(screen.queryByText('keturi')).not.toBeInTheDocument();

  await press('Show the lines of Maistas');
  server.answer.json = { id: 'keturi' };
  await press('Take it along: keturi');
  expect(await screen.findByText('“keturi” goes along.')).toBeInTheDocument();
  await press('Hide the lines of Maistas');
  expect(screen.queryByRole('link', { name: 'keturi' })).not.toBeInTheDocument();
});

test('lines of a topic that was made after the page was loaded are there too', async () => {
  const held = ['du', 'trys', 'keturi', 'penki'].map((id) =>
    change({ ...changed(id, id, { change: 'new', isHeld: true }), topicId: 'laikas' }),
  );
  server.changes = { ...server.changes, lines: held };
  await open();
  await press('Show the lines of A new topic');
  expect(screen.getByRole('link', { name: 'keturi' })).toBeInTheDocument();
});

test('what was on the screen goes out, with the note', async () => {
  await open();
  await userEvent.type(screen.getByRole('textbox', { name: 'What’s new, for the history' }), 'More answers');
  server.releases = [release(15), ...server.releases];
  await press('Release it');
  expect(await screen.findByRole('status')).toHaveTextContent('Version 15 is live.');
  expect(server.sent).toEqual([
    { path: '/api/admin/releases', method: 'POST', body: { seen: 'seen-1', note: 'More answers' } },
  ]);
  expect(screen.getByRole('textbox')).toHaveValue('');
  expect(screen.getByRole('heading', { name: 'What changes with version 16' })).toBeInTheDocument();
});

test('nothing goes out when someone has changed the course since', async () => {
  await open();
  server.answer = { status: 409, json: { isEditingOff: false } };
  server.changes = { ...server.changes, seen: 'seen-2', lines: [ICE] };
  await userEvent.type(screen.getByRole('textbox'), 'More answers');
  await press('Release it');
  expect(await screen.findByRole('alert')).toHaveTextContent('look at it again');
  expect(screen.getByText('One change')).toBeInTheDocument();
  expect(screen.getByRole('textbox')).toHaveValue('More answers');
  await press('Release it');
  await waitFor(() => expect(server.sent.map(({ body }) => body)).toHaveLength(2));
  expect(server.sent[1]?.body).toEqual({ seen: 'seen-2', note: 'More answers' });
});

test('a problem stops the release, and leads to its line', async () => {
  const message = 'not in the dictionary: kiek';
  server.changes = { ...server.changes, seen: null, problems: [{ id: 'kiek', message }] };
  await open();
  expect(screen.getByText(/One problem first\./)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'See it' })).toHaveAttribute('href', '/admin/course/line/kiek');
  expect(releaseIt()).toBeDisabled();
});

test('a problem of a topic leads to the topic', async () => {
  const problems = ['a', 'b'].map((message) => ({ id: 'maistas', message }));
  server.changes = { ...server.changes, seen: null, problems };
  await open();
  expect(screen.getByRole('link', { name: 'See the first one' })).toHaveAttribute(
    ...['href', '/admin/course?topic=maistas'],
  );
});

test('a line waits, goes along or comes back with its newest text', async () => {
  await open();
  server.answer.json = { id: 'ledus' };
  await press('Wait: Aš mėgstu ledus.');
  expect(await screen.findByText('“Aš mėgstu ledus.” waits for a later version.')).toBeInTheDocument();
  await press('Take it along: Kokia kaina?');
  await screen.findByText('“Kokia kaina?” goes along.');
  await press('Bring it back: Ar turite kortelę?');
  await screen.findByText('“Ar turite kortelę?” stays in the course.');
  expect(server.sent).toEqual([
    ...[
      { path: '/api/admin/lines/ledus', isHeld: true },
      { path: '/api/admin/lines/kaina', isHeld: false },
    ].map(({ path, isHeld }) => ({ path, method: 'PUT', body: { version: 7, line: WRITTEN, isHeld } })),
    { path: '/api/admin/lines/kortele/restore?version=7', method: 'POST', body: null },
  ]);
});

test('an admin can go back to an earlier version, after a question', async () => {
  await open();
  expect(rows().slice(4)).toEqual([
    'Version 1424 December 2025, OnaNew wordsLive',
    'Version 1323 December 2025, a deploymentGo back to it',
    'Version 1222 December 2025, OnaGo back to it',
  ]);
  await press('Go back to it: version 13');
  const dialog = within(await screen.findByRole('dialog', { name: 'Go back to version 13?' }));
  server.answer.json = { number: 13 };
  await userEvent.click(dialog.getByRole('button', { name: 'Go back' }));
  expect(await screen.findByText('Version 13 is live.')).toBeInTheDocument();
  expect(server.sent).toEqual([{ path: '/api/admin/releases/13/live', method: 'POST', body: null }]);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('a line that the draft has lost can’t be brought back', async () => {
  server.changes = { ...server.changes, lines: [{ ...GONE, isGone: true, by: null }] };
  await open();
  expect(rows()[0]).toBe('Before: Ar turite kortelę? Taken outPhrase in Maistas');
});

test('a line that is taken out shows what learners have, not what someone wrote before', async () => {
  server.changes = { ...server.changes, lines: [{ ...GONE, live: 'Ar turi kortelę?' }] };
  await open();
  expect(rows()[0]).toMatch(/^Before: Ar turi kortelę\? Taken out/);
});

test('an answer that is no longer right is shown next to the new ones', async () => {
  const more = { field: 'alternatives', before: 'Ledai!', after: 'Man patinka ledai.' } as const;
  server.changes = { ...server.changes, lines: [change(ICE.line, [more])] };
  await open();
  expect(rows()[0]).toContain('Before: Ledai!');
  expect(rows()[0]).not.toContain('Also right: Man');
});

test('a new word for the dictionary is shown', async () => {
  server.changes = { ...server.changes, lines: [], newWords: ['Rima', 'Žilvinas'] };
  await open();
  expect(screen.getByText('Words for the dictionary:')).toHaveTextContent('Rima, Žilvinas');
  expect(releaseIt()).toBeEnabled();
});

test('the note stays when the changes can’t be loaded again', async () => {
  await open();
  await userEvent.type(screen.getByRole('textbox'), 'More answers');
  server.answer = { status: 409, json: { isEditingOff: false } };
  const { changes } = server;
  server.changes = undefined as never;
  await press('Release it');
  server.changes = changes;
  await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('textbox')).toHaveValue('More answers');
});

test('of many versions, only the last ones and the live one are there at first', async () => {
  server.releases = Array.from({ length: 20 }, (_, at) => release(20 - at));
  await open();
  const versions = () => rows().flatMap((row) => row?.match(/^Version (..)/)?.[1] ?? []);
  expect(versions()).toEqual(['20', '19', '18', '17', '16', '14']);
  await press('Show all 20');
  expect(versions()).toHaveLength(20);
});

test('an editor sees it all, but can’t release', async () => {
  await open(['check-lines', 'edit-course']);
  expect(screen.getByText('Only an admin can release.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Release it|Go back/ })).not.toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /^Wait/ })).toHaveLength(2);
});

test('nothing can be done while the course comes from the files', async () => {
  server.changes.editing = 'off';
  await open();
  expect(screen.getByText(/The course still comes from the files/)).toBeInTheDocument();
  expect(releaseIt()).toBeDisabled();
  expect(screen.queryByRole('button', { name: /^(Wait|Take|Bring|Go back)/ })).not.toBeInTheDocument();
});

test('without a change there is nothing to release', async () => {
  server.changes = { ...server.changes, isSame: true, lines: [] };
  await open();
  expect(screen.getByText('Nothing. Learners have all of it already.')).toBeInTheDocument();
  expect(releaseIt()).toBeDisabled();
});
