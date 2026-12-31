import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { AdminLine, SavedCheck } from '@/api/admin';
import { line, noChanges, ONA, saved, silent, topic } from '../lines';

const held = (id: string, change: Partial<AdminLine> = {}): AdminLine => ({
  ...{ ...line(id, id, `the ${id}`, 'seima'), isHeld: true, ...change },
});
const [MOTHER, FATHER] = [held('mama'), silent(held('tetis'))];
const FAMILY = topic('seima', 'Šeima', 'Family');

let server: {
  lines: AdminLine[];
  checks: SavedCheck[];
  editing: 'on' | 'off';
  sent: { path: string; body: unknown }[];
  answer: { status: number; json: unknown };
};
beforeEach(() => {
  server = {
    ...{ lines: [MOTHER, FATHER], editing: 'on', sent: [], answer: { status: 200, json: { number: 2 } } },
    checks: ['mama', 'tetis'].map((id) => saved(id, id, 'text')),
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

async function open() {
  vi.stubGlobal('fetch', async (request: Request) => {
    const { pathname } = new URL(request.url);
    if (request.method === 'POST') {
      server.sent.push({ path: pathname, body: await request.json() });
      return Response.json(server.answer.json, { status: server.answer.status });
    }
    const answers: Record<string, unknown> = {
      '/api/admin/me': {
        ...{ learner: ONA, name: 'Ona', role: 'editor' },
        rights: ['check-lines', 'edit-course'],
      },
      '/api/admin/lines': {
        topics: [{ ...FAMILY, lessons: [server.lines.map(({ id }) => id)] }],
        ...{ lines: server.lines, editing: server.editing },
      },
      '/api/admin/checks': server.checks,
      '/api/admin/changes': noChanges,
    };
    return Response.json(answers[pathname]);
  });
  await renderAt('/admin/course?topic=seima', { wide: true, account: fakeAccount(null).service });
  await screen.findByRole('heading', { name: 'Šeima' });
}
const waiting = () => within(screen.getByRole('region', { name: 'Not ready yet' }));
const button = () => screen.queryByRole('button', { name: /^Mark/ });

test('all lines that someone marked as right become ready at once', async () => {
  await open();
  expect(waiting().getByText('2 lines aren’t ready yet')).toBeInTheDocument();
  expect(waiting().getByText('One has no sound yet. It can still go out.')).toBeInTheDocument();
  server.lines = [MOTHER, FATHER].map((one) => ({ ...one, isHeld: false }));
  await userEvent.click(screen.getByRole('button', { name: 'Mark 2 as ready' }));

  expect(await screen.findByText('2 lines are ready.')).toBeInTheDocument();
  await waitFor(() => expect(button()).not.toBeInTheDocument());
  const lines = ['mama', 'tetis'].map((id) => ({ id, version: 1 }));
  expect(server.sent).toEqual([{ path: '/api/admin/topics/seima/ready', body: { lines } }]);
});

test('the others stay, and the page says why', async () => {
  const more = ['sesuo', 'brolis', 'sunus'].map((id) => held(id));
  const strange = held('dukkra', { problems: ['not in the dictionary: dukkra'] });
  server.lines = [MOTHER, ...more, strange, held('teta', { isOut: true })];
  server.checks = [
    ...['mama', 'dukkra'].map((id) => saved(id, id, 'text')),
    saved('1', 'sesuo', 'text', { isRight: false }),
    saved('2', 'brolis', 'sound'),
  ];
  await open();
  expect(waiting().getByText('5 lines aren’t ready yet')).toBeInTheDocument();
  expect(
    waiting().getByText('What stays: 2 aren’t checked, one is marked as wrong and one has a problem.'),
  ).toBeInTheDocument();
  expect(button()).toHaveTextContent('Mark 1 as ready');
});

test('without a check, there is nothing to press', async () => {
  server.checks = [];
  await open();
  expect(waiting().getByText('Someone has to look first: 2 aren’t checked.')).toBeInTheDocument();
  expect(button()).not.toBeInTheDocument();
});

test('a line that has changed since stays, and the page says so', async () => {
  await open();
  server.answer.json = { number: 1 };
  await userEvent.click(screen.getByRole('button', { name: 'Mark 2 as ready' }));
  expect(
    await screen.findByText('One line is ready. One line has changed since, and stays.'),
  ).toBeInTheDocument();
});

test('more lines than the server takes at once go in parts', async () => {
  const many = Array.from({ length: 501 }, (_, at) => held(`n${at}`));
  server.lines = many;
  server.checks = many.map(({ id }) => saved(id, id, 'text'));
  await open();
  await userEvent.click(screen.getByRole('button', { name: 'Mark 501 as ready' }));
  await waitFor(() => expect(server.sent).toHaveLength(2));
  expect(server.sent[1]?.body).toEqual({ lines: [{ id: 'n500', version: 1 }] });
});

test('when it doesn’t work, it can be tried again', async () => {
  await open();
  for (const [status, reason] of [
    [500, 'That didn’t work. Try again.'],
    [409, 'The course has changed in the meantime.'],
  ] as const) {
    server.answer = { status, json: { problem: 'editing-off' } };
    await userEvent.click(screen.getByRole('button', { name: 'Mark 2 as ready' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(reason));
  }
});

test('nothing becomes ready while the course comes from git', async () => {
  server.editing = 'off';
  await open();
  expect(button()).toBeDisabled();
});

test('a filter shows what isn’t ready in every topic', async () => {
  server.lines = [MOTHER, { ...FATHER, isHeld: false }];
  await open();
  await userEvent.click(screen.getByRole('button', { name: 'Not ready' }));
  expect(await screen.findByText('1 line')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'mama' })).toBeInTheDocument();
});
