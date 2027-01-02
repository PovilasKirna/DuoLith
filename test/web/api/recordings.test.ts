import { afterEach, expect, test, vi } from 'vitest';
import { loadRecordings, loadVoiceRecordings } from '@/api/recordings';
import { spokenBy } from '@/audio/sound';

afterEach(() => vi.unstubAllGlobals());

const answer = (respond: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(respond));

test('finds a recording by its text', async () => {
  const cat = { text: 'katė', hash: 'a1', voice: 'alice', way: 'list', number: 2, says: null, meaning: null };
  answer(async () => Response.json([cat]));
  expect((await loadRecordings()).get('katė')).toEqual(cat);
});

test('finds a recording for a talk by its voice and its text', async () => {
  const line = { text: 'ko norėtumėte', voice: 'zilvinas', hash: 'b2' };
  answer(async () => Response.json([line]));
  const recordings = await loadVoiceRecordings();
  expect(recordings.get(spokenBy('zilvinas', line.text))).toBe('b2');
  expect(recordings.get(spokenBy('rima', line.text))).toBeUndefined();
});

test.each([
  ['the API fails', async () => new Response(null, { status: 500 })],
  ['there is no connection', () => Promise.reject(new TypeError('Offline'))],
])('nothing has a recording when %s, and the app starts all the same', async (_, respond) => {
  answer(respond);
  expect((await loadRecordings()).size).toBe(0);
  expect((await loadVoiceRecordings()).size).toBe(0);
});
