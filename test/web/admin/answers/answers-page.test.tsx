import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Answers } from '@/api/admin';
import { noChanges, ONA } from '../lines';

const topic = { topic: 'Maistas', level: 1, version: 7 };
const ICE = { id: 'p-ledus', lt: 'Aš mėgstu ledus.', en: 'I like ice cream.', ...topic };
const MILK = { id: 'p-pienas', lt: 'Ar mėgsti pieną?', en: 'Do you like milk?', ...topic };
const at = '2025-12-20T10:00:00Z';

let server: { answers: Answers; status: number; conflict: object | null; sent: unknown[]; isClosed: boolean };

beforeEach(() => {
  server = {
    answers: {
      toDecide: [
        { line: ICE, given: 'Man patinka ledai.', exercises: ['typing'], people: 14 },
        { line: MILK, given: 'Ar mėgsti pieno?', exercises: ['sentence', 'typing'], people: 5 },
      ],
      decided: [
        { line: MILK, given: 'Ar tau patinka pienas?', isAccepted: true, by: 'Jonas', at },
        { line: ICE, given: 'Aš mėgstu ledas.', isAccepted: false, by: null, at },
      ],
      editing: 'on',
    },
    ...{ status: 204, conflict: null, sent: [], isClosed: false },
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

async function open(rights = ['edit-course', 'decide-answers', 'see-insights']) {
  vi.stubGlobal('fetch', async (request: Request) => {
    const { pathname } = new URL(request.url);
    if (request.method === 'POST') {
      server.sent.push({ path: pathname, body: await request.json() });
      return server.conflict
        ? Response.json(server.conflict, { status: server.status })
        : new Response(null, { status: server.status });
    }
    if (pathname === '/api/admin/me')
      return Response.json({ learner: ONA, name: 'Ona', role: 'admin', rights });
    if (pathname === '/api/admin/changes') return Response.json(noChanges);
    return server.isClosed ? new Response(null, { status: 404 }) : Response.json(server.answers);
  });
  await renderAt('/admin/answers', { wide: true, account: fakeAccount(null).service });
}
const rows = () => screen.queryAllByRole('listitem').map((row) => row.textContent);
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

test('what people wrote is next to the right answer, with how many they were', async () => {
  await open();
  await screen.findByRole('button', { name: 'To look at (2)', pressed: true });
  expect(rows()).toEqual([
    'I like ice cream.TypingThey wroteMan patinka ledai.Right nowAš mėgstu ledus.Level 1, Maistas14 peopleIt’s wrongAccept it',
    'Do you like milk?Tiles, TypingThey wroteAr mėgsti pieno?Right nowAr mėgsti pieną?Level 1, Maistas5 peopleIt’s wrongAccept it',
  ]);
});

test('an accepted answer leaves the list, and goes out with the next release', async () => {
  await open();
  await screen.findByRole('button', { name: 'To look at (2)' });
  server.answers = { ...server.answers, toDecide: server.answers.toDecide.slice(1) };
  await press('Accept it: Man patinka ledai.');
  expect(await screen.findByText('“Man patinka ledai.” is right with the next release.')).toBeInTheDocument();
  expect(server.sent).toEqual([
    {
      path: '/api/admin/answers/decisions',
      body: { lineId: 'p-ledus', version: 7, given: 'Man patinka ledai.', isAccepted: true },
    },
  ]);
  expect(rows()).toHaveLength(1);
  // Whoever uses the keyboard goes on in the list, because the button is gone.
  expect(screen.getByRole('region', { name: 'To look at (1)' })).toHaveFocus();
});

test('earlier decisions can be looked at, and a wrong one can still be accepted', async () => {
  await open();
  await screen.findByRole('button', { name: 'To look at (2)' });
  await press('Accepted');
  expect(rows()).toEqual([expect.stringContaining('Jonas, 20 December')]);
  expect(screen.getByRole('link', { name: 'Open the line: Do you like milk?' })).toHaveAttribute(
    'href',
    '/admin/course/line/p-pienas',
  );
  await press('Wrong');
  expect(rows()).toEqual([expect.stringContaining('Someone who left')]);
  const row = within(screen.getByRole('listitem'));
  expect(row.queryByRole('button', { name: /wrong/ })).not.toBeInTheDocument();
  expect(row.getByRole('button', { name: 'Accept it: Aš mėgstu ledas.' })).toBeInTheDocument();
});

test('nothing can be accepted while the course comes from git, but an answer can be wrong', async () => {
  server.answers.editing = 'off';
  await open();
  expect(await screen.findAllByRole('button', { name: /^It’s wrong/ })).toHaveLength(2);
  expect(screen.queryByRole('button', { name: /^Accept it/ })).not.toBeInTheDocument();
  expect(screen.getByText(/You can say that an answer is wrong/)).toBeInTheDocument();
});

test.each([
  { status: 409, conflict: { isEditingOff: true }, says: /comes from the files of the project here, so/ },
  { status: 409, conflict: { isEditingOff: false }, says: /changed that sentence in the meantime/ },
  { status: 404, conflict: null, says: /changed that sentence in the meantime/ },
  { status: 400, conflict: null, says: /20 other right answers, each with at most 200/ },
  { status: 500, conflict: null, says: 'That didn’t work. Try again.' },
])('it says why nothing was saved: $status $conflict', async ({ status, conflict, says }) => {
  await open();
  await screen.findByRole('button', { name: 'To look at (2)' });
  Object.assign(server, { status, conflict });
  await press('It’s wrong: Ar mėgsti pieno?');
  expect(await screen.findByText(says)).toBeInTheDocument();
  expect(rows()).toHaveLength(2);
});

test('someone whose role was taken away doesn’t get to see more', async () => {
  await open();
  await screen.findByRole('button', { name: 'To look at (2)' });
  Object.assign(server, { status: 404, isClosed: true });
  await press('It’s wrong: Ar mėgsti pieno?');
  await vi.waitFor(() => expect(screen.queryByText('Ar mėgsti pieno?')).not.toBeInTheDocument());
});

test('an empty list says when something comes', async () => {
  server.answers = { ...server.answers, toDecide: [] };
  await open();
  expect(await screen.findByText(/once three people gave it/)).toBeInTheDocument();
});
