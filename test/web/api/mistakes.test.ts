import { afterEach, expect, test, vi } from 'vitest';
import { findMistakes } from '@/api/mistakes';

afterEach(() => vi.unstubAllGlobals());

const answerWith = (status: number, body: unknown = null) =>
  vi.stubGlobal('fetch', async () => Response.json(body, { status }));

test('the mistakes are those that the server has', async () => {
  const mistakes = [{ itemId: 'w-kate', exercise: 'typing', given: 'kate', at: '2026-12-29T10:00:00Z' }];
  answerWith(200, { mistakes });
  expect(await findMistakes('w-kate')).toEqual(mistakes);
});

test.each([401, 404])('after a %i there are none', async (status) => {
  answerWith(status);
  expect(await findMistakes('w-kate')).toEqual([]);
});

test('anything else is an error', async () => {
  answerWith(503);
  await expect(findMistakes('w-kate')).rejects.toThrow('Finding mistakes: 503');
});
