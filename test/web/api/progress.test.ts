import { afterEach, expect, test, vi } from 'vitest';
import { progressServer } from '@/api/progress';

const snapshot = { revision: 4 };
const event = { kind: 'answer', id: 'a', at: '2026-12-29T18:30:00.000Z', itemId: 'w-kate' } as never;

/** Answers one request, and tells what was asked. */
function serve(answer: Response) {
  const fetch = vi.fn(async (request: Request) => {
    asked.push(`${request.method} ${new URL(request.url).pathname}`, await request.clone().text());
    return answer;
  });
  const asked: string[] = [];
  vi.stubGlobal('fetch', fetch);
  return asked;
}
const problem = (status: number) => Response.json({ title: 'No' }, { status });

afterEach(() => vi.unstubAllGlobals());

test('someone new has no progress', async () => {
  serve(new Response(null, { status: 204 }));
  expect(await progressServer.read()).toBeNull();
  serve(Response.json(snapshot));
  expect(await progressServer.read()).toEqual(snapshot);
});

test('only identifying sends the guest key', async () => {
  const first = serve(Response.json(snapshot));
  await progressServer.identify('secret');
  expect(first).toEqual(['POST /api/progress/events', '{"events":[],"guestKey":"secret"}']);
  const next = serve(Response.json(snapshot));
  expect(await progressServer.send([event], 'me')).toEqual(snapshot);
  expect(next[1]).toBe(JSON.stringify({ events: [event], learner: 'me' }));
});

test('a guest key that has ended is no reason to try again', async () => {
  for (const [status, reason] of [
    [401, 'ended'],
    [409, 'someone-else'],
    [410, 'gone'],
  ] as const) {
    serve(problem(status));
    expect(await progressServer.identify('secret')).toBe(reason);
  }
  serve(problem(500));
  await expect(progressServer.identify('secret')).rejects.toThrow('500');
});

test('joining tells the API who is signed in, and what the learner said', async () => {
  const asked = serve(Response.json({ outcome: 'left-out' }));
  expect(await progressServer.join('secret', 'me', { add: false, hasUnsent: true, import: undefined })).toBe(
    'left-out',
  );
  expect(asked).toEqual([
    'POST /api/account/guest',
    '{"guestKey":"secret","learner":"me","add":false,"hasUnsent":true}',
  ]);
  for (const status of [401, 409]) {
    serve(problem(status));
    await expect(
      progressServer.join('secret', 'me', { add: undefined, hasUnsent: false, import: undefined }),
    ).rejects.toThrow(String(status));
  }
});

test('tells what will never work from what can be tried again', async () => {
  serve(problem(400));
  expect(await progressServer.send([event], 'me')).toBe('refused');
  serve(problem(409));
  expect(await progressServer.import({} as never)).toBe('refused');
  for (const status of [401, 429, 500]) {
    serve(problem(status));
    await expect(progressServer.send([event], 'me')).rejects.toThrow(String(status));
  }
  // The browser still has the progress, so an import that makes no sense is no reason to go on without it.
  serve(problem(400));
  await expect(progressServer.import({} as never)).rejects.toThrow('400');
});
