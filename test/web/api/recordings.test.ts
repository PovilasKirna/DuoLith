import { afterEach, expect, test, vi } from 'vitest';
import { loadRecordings } from '@/api/recordings';

afterEach(() => vi.unstubAllGlobals());

const answer = (respond: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(respond));

test('finds a recording by its text', async () => {
  const cat = { text: 'katė', hash: 'a1', voice: 'alice', way: 'list', number: 2, says: null, meaning: null };
  answer(async () => Response.json([cat]));
  expect((await loadRecordings()).get('katė')).toEqual(cat);
});

test.each([
  ['the API fails', async () => new Response(null, { status: 500 })],
  ['there is no connection', () => Promise.reject(new TypeError('Offline'))],
])('nothing has a recording when %s, and the app starts all the same', async (_, respond) => {
  answer(respond);
  expect((await loadRecordings()).size).toBe(0);
});
