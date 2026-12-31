import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import type { AdminLine, RecordingMade, RecordingOrder } from '@/api/admin';
import { line, ONA, saved, silent, topics } from './lines';

const CAKE = line('a', 'tortas', 'birthday cake');
const DRILL = line('b', 'Tortas', 'birthday cake', 'gimtadienis', 'a');
const FLOWER = line('c', 'gėlė', 'flower');
const COMPARED = { ...line('d', 'dovana', 'present'), newRecordings: 2 };
const wrong = [CAKE, DRILL, FLOWER, COMPARED].map(({ id, recording }) =>
  saved(id, id, 'sound', { isRight: false, hash: recording?.hash }),
);

type Options = {
  lines?: AdminLine[];
  show?: string;
  wide?: boolean;
  /** What making each of them gives. It can take its time. */
  make?: (order: RecordingOrder) => Promise<Partial<RecordingMade>>;
  credits?: () => Response;
};

async function open({
  lines = [CAKE, DRILL, FLOWER, COMPARED],
  show = 'sound',
  wide = true,
  make,
  credits: answer,
}: Options = {}) {
  const orders: RecordingOrder[] = [];
  vi.stubGlobal('fetch', async (request: Request) => {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/admin/checks' && request.method === 'POST')
      return new Response(null, { status: 204 });
    if (request.method === 'POST') {
      const order: RecordingOrder = await request.json();
      orders.push(order);
      const recording = { ...FLOWER.recording, text: order.text, hash: `new-${order.text}` };
      return Response.json({ recording, problem: null, credits: order.credits, ...(await make?.(order)) });
    }
    if (answer && pathname.endsWith('/credits')) return answer();
    const credits = orders.reduce((sum, order) => sum + order.credits, 1000);
    const answers: Record<string, unknown> = {
      '/api/admin/me': {
        learner: ONA,
        name: 'Ona',
        role: 'admin',
        rights: ['check-lines', 'make-recordings'],
      },
      '/api/admin/lines': { topics, lines },
      '/api/admin/checks': wrong,
      '/api/admin/recordings/credits': {
        canMake: true,
        used: [
          { name: 'Ona', credits },
          { name: null, credits: 5 },
        ],
      },
    };
    return Response.json(answers[pathname]);
  });
  await renderAt(`/admin/check/list?show=${show}`, { wide, account: fakeAccount(null).service });
  return { orders };
}

/** It's off until the server has said whether it can be used. */
const button = (name: string | RegExp) =>
  waitFor(() => {
    const found = screen.getByRole('button', { name });
    expect(found).toBeEnabled();
    return found;
  });

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

test('one for each text that has nothing new yet, and then what it cost', async () => {
  const { orders } = await open();
  expect(await screen.findByText('1,005 credits used this month.')).toBeInTheDocument();
  expect(screen.getByText(/Ona 1,000, Someone who left 5/)).toBeInTheDocument();
  await userEvent.click(await button('Make one for each, 42 credits'));
  expect(await screen.findByText('1,047 credits used this month.')).toBeInTheDocument();
  expect(orders.map(({ reads }) => reads)).toEqual(['Čia yra tortas. Tortas.', 'Čia yra gėlė. Gėlė.']);
  expect(new Set(orders.map(({ id }) => id)).size).toBe(2);
  expect(screen.queryByRole('button', { name: /^Make one for each/ })).not.toBeInTheDocument();
  expect(screen.getByRole('row', { name: /gėlė/ })).toHaveTextContent('1 to hear');
  expect(screen.getByRole('row', { name: /dovana/ })).toHaveTextContent('2 to compare');
});

test('what was just made can be listened to at once, and a wrong one made again', async () => {
  const { orders } = await open({ lines: [FLOWER].map(silent), show: 'silent' });
  await userEvent.click(await button(/^Make one for each/));
  await waitFor(() => expect(screen.getByRole('row', { name: /gėlė/ })).toHaveTextContent('1 to hear'));
  await userEvent.click(screen.getByRole('link', { name: 'Listen to these' }));
  expect(await screen.findByText(/^It’s new/)).toBeInTheDocument();
  await userEvent.click(await button('Sound is wrong'));
  await userEvent.click(await screen.findByRole('link', { name: 'All lines' }));
  expect(await button(/^Make one for each/)).toBeInTheDocument();
  expect(orders).toHaveLength(1);
});

test('it can be stopped, and the one that is paid for still arrives', async () => {
  let finish = () => {};
  const make = () =>
    new Promise<object>((resolve) => {
      finish = () => resolve({});
    });
  const { orders } = await open({ make });
  await userEvent.click(await button(/^Make one for each/));
  expect(await screen.findByText('Being made')).toBeInTheDocument();
  expect(screen.getByText('0 of 2 made')).toBeInTheDocument();
  await userEvent.click(await button('Stop'));
  finish();
  expect(await button('Make one for each, 19 credits')).toBeInTheDocument();
  expect(orders).toHaveLength(1);
});

test('without credits it stops at once, but one that can’t be cut doesn’t hold up the others', async () => {
  const problems = ['not-cut', 'no-credits'] as const;
  const { orders } = await open({
    lines: [CAKE, FLOWER, line('e', 'arbata', 'tea')].map(silent),
    show: 'silent',
    make: async () => ({ recording: null, problem: problems[orders.length - 1] }),
  });
  await userEvent.click(await button(/^Make one for each/));
  expect(await screen.findByRole('alert')).toHaveTextContent('There are no credits left for this month');
  expect(orders).toHaveLength(2);
});

test('after a lost connection it goes on with the same order', async () => {
  let isGone = true;
  const { orders } = await open({
    make: async () => {
      if (isGone) throw new TypeError('Failed to fetch');
      return {};
    },
  });
  const start = await button(/^Make one for each/);
  vi.useFakeTimers({ shouldAdvanceTime: true });
  fireEvent.click(start);
  await act(() => vi.advanceTimersByTimeAsync(200_000));
  vi.useRealTimers();
  expect(await screen.findByRole('alert')).toHaveTextContent('The connection was gone');
  isGone = false;
  await userEvent.click(await button(/^Make one for each/));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument());
  const ids = new Map(orders.map(({ text, id }) => [text, id]));
  expect(new Set(orders.map(({ id }) => id))).toEqual(new Set(ids.values()));
  expect(ids.size).toBe(2);
});

test('it goes on when someone leaves the list, and cannot be started twice', async () => {
  let finish = () => {};
  const make = () =>
    new Promise<object>((resolve) => {
      finish = () => resolve({});
    });
  const { orders } = await open({ make });
  await userEvent.click(await button(/^Make one for each/));
  await userEvent.click(screen.getByRole('link', { name: 'Listen to these' }));
  await userEvent.click(await screen.findByRole('link', { name: 'All lines' }));
  expect(await button('Stop')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Make one for each/ })).not.toBeInTheDocument();
  finish();
  await waitFor(() => expect(orders).toHaveLength(2));
});

test('on a phone it can also be stopped from a list with nothing in it', async () => {
  await open({ make: () => new Promise(() => {}), wide: false });
  await userEvent.click(await button(/^Make all/));
  await userEvent.type(screen.getByRole('searchbox'), 'xyz');
  await waitFor(() =>
    expect(screen.queryByRole('link', { name: 'Listen to these' })).not.toBeInTheDocument(),
  );
  expect(await button('Stop')).toBeInTheDocument();
});

test('one that was paid but not cut is named, and the others go on', async () => {
  await open({
    make: async ({ text }) => (text === 'tortas' ? { recording: null, problem: 'not-cut' } : {}),
  });
  await userEvent.click(await button(/^Make one for each/));
  const paid = await screen.findByText(/^Paid, but/);
  expect(paid).toHaveTextContent('couldn’t be cut off: tortas');
  await waitFor(() => expect(screen.getByRole('row', { name: /gėlė/ })).toHaveTextContent('1 to hear'));
  expect(paid).toBeInTheDocument();
});

test('without an answer about the credits it says so, and asks again', async () => {
  let isThere = false;
  await open({
    credits: () =>
      isThere ? Response.json({ canMake: true, used: [] }) : new Response(null, { status: 500 }),
  });
  expect(await screen.findByRole('alert')).toHaveTextContent('isn’t possible without a connection');
  isThere = true;
  await userEvent.click(await button('Try again'));
  expect(await button(/^Make one for each/)).toBeInTheDocument();
});

test('more than 500 credits asks again, and the lowest button costs nothing', async () => {
  const lines = Array.from({ length: 30 }, (_, i) => silent(line(`s${i}`, `žodis${i}`, `word ${i}`)));
  const { orders } = await open({ lines, show: 'silent', wide: false });
  await userEvent.click(await button(/^Make all, \d+ credits/));
  const dialog = await screen.findByRole('dialog', { name: 'Make 30 recordings?' });
  expect(within(dialog).getAllByRole('button').at(-1)).toHaveTextContent('Not now');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Not now' }));
  await waitFor(() => expect(screen.getByRole('button', { name: /^Make all/ })).toHaveFocus());
  expect(orders).toEqual([]);
  await userEvent.click(await button(/^Make all/));
  await userEvent.click(await button('Make them'));
  await waitFor(() => expect(orders).toHaveLength(30));
});
