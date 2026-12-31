import { afterEach, expect, test, vi } from 'vitest';
import { mistakesOn } from '@/api/mistakes';

afterEach(() => vi.unstubAllGlobals());

function answerWith(status: number, body: unknown = null) {
  const fetch = vi.fn(async (_: Request) => Response.json(body, { status }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

test('the mistakes are those that the server has for the course on the screen', async () => {
  const mistakes = [{ itemId: 'w-kate', exercise: 'typing', given: 'kate', at: '2026-12-29T10:00:00Z' }];
  const fetch = answerWith(200, { mistakes });
  expect(await mistakesOn(7)({ wordId: 'w-kate' })).toEqual(mistakes);
  const [request] = fetch.mock.calls[0] as [Request];
  expect(request.url).toMatch(/\/api\/progress\/mistakes\/w-kate\?courseVersion=7$/);
});

test('a form has an address of its own', async () => {
  const fetch = answerWith(200, { mistakes: [] });
  await mistakesOn(7)({ form: 'genitive' });
  const [request] = fetch.mock.calls[0] as [Request];
  expect(request.url).toMatch(/\/api\/progress\/mistakes\/forms\/genitive\?courseVersion=7$/);
});

test.each([401, 404])('after a %i there are none', async (status) => {
  answerWith(status);
  expect(await mistakesOn(7)({ wordId: 'w-kate' })).toEqual([]);
});

test('anything else is an error', async () => {
  answerWith(503);
  await expect(mistakesOn(7)({ wordId: 'w-kate' })).rejects.toThrow('Finding mistakes: 503');
});
