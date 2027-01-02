import { afterEach, expect, expectTypeOf, test, vi } from 'vitest';
import { api, type Schema } from '@/api/client';
import type { Item } from '@/types';

afterEach(() => vi.unstubAllGlobals());

test('asks the site’s own API, and gives back what it sends', async () => {
  const sent: Schema<'LessonContent'> = {
    version: 3,
    lesson: {
      id: 'raides-1',
      name: 'Lesson 1',
      kind: 'new',
      parts: 3,
      itemIds: ['w-kate'],
      topicId: 'raides',
      level: 1,
    },
    items: [{ kind: 'word', id: 'w-kate', lt: 'katė', en: 'cat', syllables: null }],
    wrongOptions: [],
  };
  const fetch = vi.fn(async (_request: Request) => Response.json(sent));
  const { data } = await api.GET('/api/course/{version}/lessons/{lessonId}', {
    params: { path: { version: 3, lessonId: 'raides-1' } },
    fetch,
  });
  expect(data).toEqual(sent);
  expect(new URL(fetch.mock.calls[0]?.[0].url ?? '').pathname).toBe('/api/course/3/lessons/raides-1');
});

test('a missing lesson is an error, not data', async () => {
  const fetch = async () => Response.json({ status: 404 }, { status: 404 });
  const { data, response } = await api.GET('/api/course/{version}/lessons/{lessonId}', {
    params: { path: { version: 3, lessonId: 'nothing' } },
    fetch,
  });
  expect(data).toBeUndefined();
  expect(response.status).toBe(404);
});

test('the API and the app agree on what a line is', () => {
  // Checked by `npm run typecheck`.
  // No lesson can play a talk yet.
  expectTypeOf<Exclude<Schema<'Item'>, { kind: 'talk' }>>().toExtend<Item>();
  expectTypeOf<Item>().toExtend<Schema<'Item'>>();
});
