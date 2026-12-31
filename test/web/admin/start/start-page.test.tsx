import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { AdminLine, AdminTopic, Answers, CourseChanges, HistoryEntry, SavedCheck } from '@/api/admin';
import { line, noAnswers, noChanges, ONA, saved, silent, topics } from '../lines';

const CAKE = line('tortas', 'tortas', 'cake');
const RAIN = silent(line('lyja', 'Lyja.', 'It’s raining.', 'orai'));
const change = (one: AdminLine) => ({
  line: one,
  live: null,
  changes: [],
  by: 'Ona',
  isGone: false,
  waits: one.isHeld,
});
const wrong = {
  line: { id: 'tortas', lt: 'tortas', en: 'cake', topic: 'Orai', level: 1, version: 1 },
  ...{ given: 'tortos', exercises: ['typing' as const], people: 4 },
};
const did = (kind: HistoryEntry['kind'], more: Partial<HistoryEntry>): HistoryEntry => ({
  ...{ kind, at: '2025-12-30T10:00:00Z', by: 'Ona', isByServer: false, about: null, lineId: null },
  ...{ changes: null, note: null, recordingBefore: null, recordingAfter: null },
  ...{ roleAfter: null, lines: null, release: null, ...more },
});

const EDITOR = ['check-lines', 'edit-course', 'decide-answers', 'see-insights'];
let server: {
  topics: AdminTopic[];
  lines: AdminLine[];
  checks: SavedCheck[];
  changes: CourseChanges | number;
  answers: Answers | number;
  history: HistoryEntry[] | number;
};

beforeEach(() => {
  server = {
    topics,
    lines: [CAKE, RAIN],
    checks: [],
    changes: {
      ...noChanges,
      lines: [change(CAKE), change(RAIN), change({ ...CAKE, id: 'kaina', isHeld: true })],
      problems: [{ id: 'lyja', message: 'no' }],
    },
    answers: { ...noAnswers, toDecide: [wrong] },
    history: [
      did('lines-checked', { lines: 12 }),
      did('line-changed', { about: 'Lyja.', lineId: 'lyja', by: 'Jonas' }),
      did('release-made-live', { release: 14 }),
      did('signed-out', {}),
    ],
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

async function open({ rights = EDITOR, wide = true, isOpen = true } = {}) {
  vi.stubGlobal('fetch', async (request: Request) => {
    const answers: Record<string, unknown> = {
      '/api/admin/me': { learner: ONA, name: 'Ona', role: 'editor', rights },
      '/api/admin/lines': { topics: server.topics, lines: server.lines, editing: 'on' },
      '/api/admin/checks': server.checks,
      '/api/admin/changes': server.changes,
      '/api/admin/answers': server.answers,
      '/api/admin/history':
        typeof server.history === 'number' ? server.history : { entries: server.history, before: null },
    };
    const answer = answers[new URL(request.url).pathname] ?? 404;
    return typeof answer === 'number' ? new Response(null, { status: answer }) : Response.json(answer);
  });
  await renderAt('/admin', { wide, account: fakeAccount(null).service });
  if (isOpen) await screen.findByRole('heading', { name: wide ? 'Start' : 'Admin' });
}
const main = () => within(screen.getByRole('main'));
const tasks = () => main().queryAllByRole('listitem');
const linkOf = (name: RegExp | string) => main().getByRole('link', { name });

test('what needs a look is there, the most urgent first, with where to go', async () => {
  await open();
  expect(tasks().map((item) => item.querySelector('b')?.textContent)).toEqual([
    'One problem stops the next release',
    'One wrong answer to look at',
    'One line has no sound yet',
    '2 of 2 lines left to check',
  ]);
  expect(linkOf(/^Fix it/)).toHaveAttribute('href', '/admin/course/line/lyja');
  expect(linkOf(/^Look/)).toHaveAttribute('href', '/admin/answers');
  expect(linkOf(/^See it/)).toHaveAttribute('href', '/admin/check/list?show=silent');
  expect(linkOf(/^Go on/)).toHaveAttribute('href', '/admin/check');
});

test('what isn’t ready yet counts apart, and nobody misses its sound', async () => {
  const waiting = { ...silent(line('du', 'du', 'two', 'skaiciai')), isHeld: false };
  const NUMBERS = { ...topics[0], id: 'skaiciai', state: 'waiting' } as AdminTopic;
  server.topics = [...topics, NUMBERS];
  server.lines = [CAKE, waiting, { ...waiting, id: 'trys', isHeld: true }, { ...RAIN, isHeld: true }];
  await open();
  const titles = () => tasks().map((item) => item.querySelector('b')?.textContent);
  expect(titles()).toContain('2 lines aren’t ready yet');
  expect(titles().join()).not.toMatch('no sound');
  expect(linkOf(/^See them/)).toHaveAttribute('href', '/admin/course?show=held');
});

test('the menu says how many wait, without the ones that aren’t ready', async () => {
  await open();
  const menu = within(screen.getByRole('navigation'));
  expect(menu.getByRole('link', { name: /^Answers/ })).toHaveTextContent('Answers1');
  expect(menu.getByRole('link', { name: /^Releases/ })).toHaveTextContent('Releases2');
  expect(menu.getByRole('link', { name: /^Check/ })).toHaveTextContent(/^Check$/);
  expect(menu.getByRole('link', { name: 'Start' })).toHaveAttribute('aria-current', 'page');
  expect(main().getByText(/^2 changes since version 14/)).toBeInTheDocument();
});

test('nothing is left when everything is done', async () => {
  server = { ...server, lines: [CAKE], changes: noChanges, answers: noAnswers };
  server.checks = [saved('1', 'tortas', 'text'), saved('2', 'tortas', 'sound')];
  await open();
  expect(main().getByText('Nothing needs a look today.')).toBeInTheDocument();
  expect(main().getByText(/^No line has changed since version 14/)).toBeInTheDocument();
});

test('only who may see the history gets what others did', async () => {
  await open();
  expect(main().queryByText('Lately')).toBeNull();
});

test('an admin sees the last three things that someone did', async () => {
  await open({ rights: [...EDITOR, 'see-history'] });
  expect(await main().findByText('Checked 12 lines')).toBeInTheDocument();
  expect(main().getByText('Lyja.')).toHaveAttribute('lang', 'lt');
  expect(main().getByText(/^Released version 14/)).toBeInTheDocument();
  expect(main().queryByText(/signed/i)).toBeNull();
});

test('someone who only checks sees nothing about releases and answers', async () => {
  await open({ rights: ['check-lines'] });
  expect(tasks()).toHaveLength(2);
  expect(main().queryByText('Next release')).toBeNull();
});

test('what did load is there, and the rest can be asked for again', async () => {
  server.answers = 503;
  await open();
  expect(main().getByText('Not everything loaded.')).toBeInTheDocument();
  expect(tasks()).toHaveLength(3);
  server.answers = { ...noAnswers, toDecide: [wrong] };
  await userEvent.click(main().getByRole('button', { name: 'Try again' }));
  expect(await main().findByText('One wrong answer to look at')).toBeInTheDocument();
  expect(main().queryByText('Not everything loaded.')).toBeNull();
});

test.each(['changes', 'answers', 'history'] as const)(
  'someone whose sign-in is too old has to sign in again, also when only the %s say so',
  async (part) => {
    server[part] = 403;
    await open({ rights: [...EDITOR, 'see-history'], isOpen: false });
    expect(await screen.findByRole('heading', { name: 'Is it you?' })).toBeInTheDocument();
  },
);

test('on a phone, the whole row leads there', async () => {
  await open({ wide: false });
  expect(linkOf(/^One wrong answer/)).toHaveAttribute('href', '/admin/answers');
  expect(linkOf('Go on checking')).toHaveAttribute('href', '/admin/check');
});
