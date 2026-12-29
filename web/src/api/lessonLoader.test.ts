import { afterEach, expect, test, vi } from 'vitest';
import { createCourse } from '@/engine/course';
import type { Item } from '@/types';
import { createLessonLoader } from './lessonLoader';

const cat: Item = { kind: 'word', id: 'w-kate', lt: 'katė', en: 'cat' };
const dog: Item = { kind: 'word', id: 'w-suo', lt: 'šuo', en: 'dog' };
const lesson = {
  id: 'raides-1',
  name: 'Lesson 1',
  kind: 'new',
  itemIds: ['w-kate'],
  topicId: 'raides',
  level: 1,
};
const content = { version: 3, lesson, items: [cat], wrongOptions: [dog] };

/** Answers each address with its body, or with an error status. */
function serve(answers: Record<string, object | number>) {
  const fetch = vi.fn(async ({ url }: Request) => {
    const answer = answers[new URL(url).pathname] ?? 404;
    return typeof answer === 'number' ? new Response(null, { status: answer }) : Response.json(answer);
  });
  vi.stubGlobal('fetch', fetch);
  return { answers, asked: () => fetch.mock.calls.map(([{ url }]) => new URL(url).pathname) };
}
const emptyCourse = () => createCourse({ items: [], levels: [] });

afterEach(() => vi.unstubAllGlobals());

test('lessons come from one version, and their lines join the course', async () => {
  const { asked } = serve({
    '/api/course': { version: 3, levels: [] },
    '/api/course/3/lessons/raides-1': content,
  });
  const course = emptyCourse();
  const load = createLessonLoader(course);
  expect(await load('raides-1')).toEqual(content);
  expect(await load('nothing')).toBeNull();
  expect(course.item('w-kate')).toEqual(cat);
  expect(course.item('w-suo')).toEqual(dog);
  expect(asked().filter((path) => path === '/api/course')).toHaveLength(1);
});

test('after a failure, the next try asks again', async () => {
  const { answers } = serve({ '/api/course': 503 });
  const load = createLessonLoader(emptyCourse());
  await expect(load('raides-1')).rejects.toThrow('The course: 503');
  answers['/api/course'] = { version: 3, levels: [] };
  answers['/api/course/3/lessons/raides-1'] = 500;
  await expect(load('raides-1')).rejects.toThrow('Lesson raides-1: 500');
  answers['/api/course/3/lessons/raides-1'] = content;
  expect(await load('raides-1')).toEqual(content);
});
