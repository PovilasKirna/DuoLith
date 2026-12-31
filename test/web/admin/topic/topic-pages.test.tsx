import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { AdminLine, AdminTopic } from '@/api/admin';
import { line, noChanges, ONA, topic } from '../lines';

const FOOD = { ...topic('maistas', 'Maistas', 'Food'), lessons: [['duona']] };
const HOME = { ...topic('namai', 'Namai', 'Home'), lessons: [[]] };
const WEATHER = { ...topic('orai', 'Orai', 'The weather', 2), lessons: [['lyja']] };
const NUMBERS = {
  ...topic('skaiciai', 'Skaičiai', 'Numbers'),
  ...{ lessons: [['vienas', 'du'], [], ['trys']], state: 'waiting' as const },
};
const held = (id: string): AdminLine => ({
  ...line(id, id, id, 'skaiciai'),
  ...{ isHeld: true, change: 'new' },
});

let server: {
  topics: AdminTopic[];
  lines: AdminLine[];
  editing: 'on' | 'off';
  sent: { method: string; path: string; body: unknown }[];
  answer: { status: number; json?: unknown };
};
beforeEach(() => {
  server = {
    topics: [FOOD, HOME, WEATHER],
    ...{ lines: [], editing: 'on', sent: [], answer: { status: 200, json: { id: 'skaiciai' } } },
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

async function open(path: string, { wide = true } = {}) {
  vi.stubGlobal('fetch', async (request: Request) => {
    const { pathname } = new URL(request.url);
    if (request.method !== 'GET') {
      server.sent.push({ method: request.method, path: pathname, body: await request.json() });
      const { status, json } = server.answer;
      return status === 204 ? new Response(null, { status }) : Response.json(json, { status });
    }
    const answers: Record<string, unknown> = {
      '/api/admin/me': {
        ...{ learner: ONA, name: 'Ona', role: 'editor' },
        rights: ['check-lines', 'edit-course'],
      },
      '/api/admin/lines': { topics: server.topics, lines: server.lines, editing: server.editing },
      '/api/admin/checks': [],
      '/api/admin/changes': noChanges,
    };
    return Response.json(answers[pathname]);
  });
  const page = await renderAt(path, { wide, account: fakeAccount(null).service });
  await screen.findByRole('heading', { level: 1 });
  return page;
}

const field = (name: string) => screen.getByRole('textbox', { name });
const choice = (name: string) => screen.getByRole('combobox', { name });
const optionsOf = (name: string) =>
  within(choice(name))
    .getAllByRole('option')
    .map(({ textContent }) => textContent);
const button = (name: string) => screen.getByRole('button', { name });
const write = async (name: string, text: string) => {
  await userEvent.clear(field(name));
  await userEvent.type(field(name), text);
};

test.each([true, false])('a new topic goes after the open one, and is open next (wide: %s)', async (wide) => {
  const { path } = await open('/admin/course?topic=maistas', { wide });
  await userEvent.click(await screen.findByRole('link', { name: 'New topic' }));
  expect(await screen.findByRole('button', { name: 'Make it' })).toBeDisabled();
  expect(choice('Comes after')).toHaveDisplayValue('Maistas');

  await write('Name in Lithuanian', 'Skaičiai');
  await write('English', 'Numbers');
  await userEvent.selectOptions(choice('Lessons'), '3');
  server.topics = [FOOD, NUMBERS, HOME, WEATHER];
  await userEvent.click(button('Make it'));

  expect(await screen.findByRole('heading', { name: 'Skaičiai' })).toBeInTheDocument();
  expect(path()).toBe('/admin/course');
  expect(server.sent).toEqual([
    {
      ...{ method: 'POST', path: '/api/admin/topics' },
      body: {
        ...{ name: 'Skaičiai', translation: 'Numbers', grammar: '' },
        ...{ level: 1, after: 'maistas', lessons: 3 },
      },
    },
  ]);
});

test('another level has other topics to come after', async () => {
  await open('/admin/course/new-topic?topic=maistas');
  expect(optionsOf('Comes after')).toEqual(['Nothing, it’s the first one of its level', 'Maistas', 'Namai']);
  await userEvent.selectOptions(choice('Level'), '2');
  expect(optionsOf('Comes after')).toEqual(['Nothing, it’s the first one of its level', 'Orai']);
  expect(choice('Comes after')).toHaveDisplayValue('Orai');
});

test('a topic says what it waits for, until it’s complete', async () => {
  server.topics = [FOOD, NUMBERS];
  server.lines = [held('vienas'), held('du'), { ...held('trys'), isOut: true }];
  await open('/admin/course?topic=skaiciai');
  expect(
    await screen.findByText(
      'Learners don’t have this topic yet: 2 lines aren’t ready yet, and lessons 2 and 3 are empty.',
    ),
  ).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /^Skaičiai.*Not ready yet$/ })).toBeInTheDocument();
});

test('a topic without lessons isn’t promised to anyone', async () => {
  server.topics = [FOOD, { ...NUMBERS, state: 'ready', lessons: [] }];
  await open('/admin/course?topic=skaiciai');
  expect(
    await screen.findByText('Learners don’t have this topic yet: it has no lessons.'),
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole('link', { name: /Skaičiai/ })).getByText('Not ready yet'),
  ).toBeInTheDocument();
});

test('a complete new topic says when learners get it', async () => {
  server.topics = [{ ...NUMBERS, state: 'ready' }];
  await open('/admin/course?topic=skaiciai');
  expect(
    await screen.findByText('This topic is new. Learners get it with the next release.'),
  ).toBeInTheDocument();
});

test('a topic that learners have can get another name, and stays where it is', async () => {
  await open('/admin/course?topic=namai');
  await userEvent.click(await screen.findByRole('link', { name: 'Change the topic' }));
  await screen.findByRole('heading', { name: 'Change the topic' });
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  expect(screen.getByText(/^Learners have this topic, so its place/)).toBeInTheDocument();

  await write('English', 'At home');
  server.answer = { status: 204 };
  await userEvent.click(button('Save'));

  expect(await screen.findByRole('heading', { name: 'Course' })).toBeInTheDocument();
  const seen = {
    ...{ name: 'Namai', translation: 'Home', grammar: '' },
    ...{ level: 1, after: 'maistas', lessons: 1 },
  };
  expect(server.sent).toEqual([
    {
      ...{ method: 'PUT', path: '/api/admin/topics/namai' },
      body: { seen, topic: { ...seen, translation: 'At home' } },
    },
  ]);
});

test('someone else’s change isn’t written over', async () => {
  await open('/admin/course/topic/namai');
  await write('English', 'At home');
  server.answer = { status: 409, json: { problem: 'changed-since' } };
  server.topics = [FOOD, { ...HOME, translation: 'The home' }];
  await userEvent.click(button('Save'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Someone has just changed this topic');
  expect(field('English')).toHaveValue('The home');
  expect(button('Save')).toBeDisabled();
});

test('a second try still compares with the topic as it was at the start', async () => {
  server.topics = [FOOD, NUMBERS];
  await open('/admin/course/topic/skaiciai');
  await write('English', 'All numbers');
  await userEvent.selectOptions(choice('Lessons'), '2');
  server.answer = { status: 409, json: { problem: 'not-possible' } };
  server.topics = [FOOD, { ...NUMBERS, name: 'Kiek', state: 'live' }];
  await userEvent.click(button('Save'));
  expect(await screen.findByText(/^Learners have this topic, so its place/)).toBeInTheDocument();
  expect(field('English')).toHaveValue('All numbers');
  await userEvent.click(button('Save'));

  await waitFor(() => expect(server.sent).toHaveLength(2));
  expect(server.sent[1]?.body).toMatchObject({
    seen: { name: NUMBERS.name, lessons: NUMBERS.lessons.length },
    topic: { translation: 'All numbers', lessons: NUMBERS.lessons.length },
  });
});

test('a topic that is only planned can get another name before it has lessons', async () => {
  server.topics = [FOOD, { ...NUMBERS, lessons: [] }];
  await open('/admin/course/topic/skaiciai');
  expect(choice('Lessons')).toHaveDisplayValue('0');
  await write('English', 'All numbers');
  server.answer = { status: 204 };
  await userEvent.click(button('Save'));
  await waitFor(() =>
    expect(server.sent[0]?.body).toMatchObject({ topic: { translation: 'All numbers', lessons: 0 } }),
  );
});

test('what can’t be saved stays on the screen, with the reason', async () => {
  server.topics = [FOOD, NUMBERS];
  await open('/admin/course/topic/skaiciai');
  await userEvent.selectOptions(choice('Lessons'), '2');
  for (const [status, json, reason] of [
    [409, { problem: 'not-possible' }, 'Only an empty lesson at the end can go'],
    [400, {}, 'Check that nothing is empty'],
    [500, {}, 'Try again'],
  ] as const) {
    server.answer = { status, json };
    await userEvent.click(button('Save'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(reason));
    expect(choice('Lessons')).toHaveValue('2');
  }
});

test('nothing can be changed while the course comes from git', async () => {
  await open('/admin/course/new-topic?topic=maistas');
  await write('Name in Lithuanian', 'Skaičiai');
  await write('English', 'Numbers');
  server.answer = { status: 409, json: { problem: 'editing-off' } };
  server.editing = 'off';
  await userEvent.click(button('Make it'));
  await waitFor(() => expect(button('Make it')).toBeDisabled());
  expect(field('English')).toHaveAttribute('readonly');
});

test('an address without a topic is a page that isn’t there', async () => {
  await open('/admin/course/topic/nothing');
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
});
