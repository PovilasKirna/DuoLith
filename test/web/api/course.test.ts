import { afterEach, expect, test, vi } from 'vitest';
import { loadCourse } from '@/api/course';
import type { Item } from '@/types';

const cat: Item = { kind: 'word', id: 'w-kate', lt: 'katė', en: 'cat', syllables: null };
const dog: Item = { kind: 'word', id: 'w-suo', lt: 'šuo', en: 'dog', syllables: null };
const lesson = {
  id: 'raides-1',
  name: 'Lesson 1',
  kind: 'new',
  parts: 3,
  itemIds: ['w-kate'],
  topicId: 'raides',
  level: 1,
};
const fish: Item = { kind: 'word', id: 'w-zuvis', lt: 'žuvis', en: 'fish', syllables: null };
const content = { version: 3, lesson, items: [cat], wrongOptions: [dog] };
const topic = { id: 'raides', name: 'Raidės', translation: 'Letters', grammar: 'Letters', lessons: [lesson] };
const notes = { version: 3, topic, items: [cat, fish] };

/** Answers each address with its body, or with an error status. */
function serve(answers: Record<string, object | number>) {
  const fetch = vi.fn(async ({ url }: Request) => {
    const answer = answers[new URL(url).pathname] ?? 404;
    return typeof answer === 'number' ? new Response(null, { status: answer }) : Response.json(answer);
  });
  vi.stubGlobal('fetch', fetch);
  return { answers, asked: () => fetch.mock.calls.map(([{ url }]) => new URL(url).pathname) };
}
const live = { version: 3, levels: [{ number: 1, name: 'First words', topics: [topic] }] };
const start = { '/api/course': live, '/api/course/3/items': { version: 3, items: [cat, dog, fish] } };

afterEach(() => vi.unstubAllGlobals());

test('the path, the lines, the lessons and the notes all come from one version', async () => {
  const { answers, asked } = serve({
    ...start,
    '/api/course/3/lessons/raides-1': content,
    '/api/course/3/topics/raides': notes,
  });
  const { course, load } = await loadCourse();
  expect(course.levels).toEqual(live.levels);
  expect(course.lesson('raides-1')).toEqual(lesson);
  expect(course.items).toEqual([cat, dog, fish]);

  answers['/api/course'] = { ...live, version: 4 };
  expect(await load.lesson('raides-1')).toEqual(content);
  expect(await load.lesson('nothing')).toBeNull();
  expect(await load.topic('raides')).toEqual(notes);
  expect(await load.topic('nothing')).toBeNull();
  expect(asked().filter((path) => path === '/api/course')).toHaveLength(1);
});

test('a word has its forms and the lines that this version of the site can show', async () => {
  const forms = [{ gender: 'feminine', one: null, many: null }];
  const known = { itemId: 'w-zuvis', form: 'žuvis' };
  const uses = [known, { itemId: 'table-1', form: 'katės' }];
  serve({ ...start, '/api/course/3/words/w-kate': { version: 3, forms, uses } });
  const { load } = await loadCourse();
  expect(await load.word('w-kate')).toEqual({ forms, uses: [known] });
  expect(await load.word('nothing')).toBeNull();
});

test('a copy from before steps had parts gets them from the course', async () => {
  const { parts, ...oldLesson } = lesson;
  serve({
    ...start,
    '/api/course/3/lessons/raides-1': { ...content, lesson: oldLesson },
    '/api/course/3/topics/raides': { ...notes, topic: { ...topic, lessons: [oldLesson] } },
  });
  const { load } = await loadCourse();
  expect((await load.lesson('raides-1'))?.lesson.parts).toBe(parts);
  expect((await load.topic('raides'))?.topic).toEqual(topic);
});

test('leaves out kinds of lines that only a later version knows, and steps that have nothing else', async () => {
  const later = { kind: 'later', id: 'x-gerti', lt: 'gerti', en: 'to drink' };
  const mixed = { ...lesson, itemIds: ['w-kate', 'x-gerti'] };
  const onlyLater = { ...lesson, id: 'raides-2', itemIds: ['x-gerti'] };
  const lessons = [mixed, onlyLater];
  serve({
    '/api/course': { ...live, levels: [{ ...live.levels[0], topics: [{ ...topic, lessons }] }] },
    '/api/course/3/items': { version: 3, items: [cat, later, dog, fish] },
    '/api/course/3/lessons/raides-1': { ...content, lesson: mixed, items: [cat, later] },
    '/api/course/3/topics/raides': { ...notes, topic: { ...topic, lessons }, items: [cat, fish, later] },
  });
  const { course, load } = await loadCourse();
  expect(course.levels).toEqual(live.levels);
  expect(course.items).toEqual([cat, dog, fish]);
  expect(await load.lesson('raides-1')).toEqual(content);
  expect(await load.topic('raides')).toEqual(notes);
});

test.each([
  ['/api/course', 'The course: 503'],
  ['/api/course/3/items', 'The lines: 503'],
])('the site can’t start without %s', async (path, message) => {
  serve({ ...start, [path]: 503 });
  await expect(loadCourse()).rejects.toThrow(message);
});

test('after a failed lesson, the next try asks again', async () => {
  const { answers } = serve({ ...start, '/api/course/3/lessons/raides-1': 500 });
  const { load } = await loadCourse();
  await expect(load.lesson('raides-1')).rejects.toThrow('Lesson raides-1: 500');
  answers['/api/course/3/lessons/raides-1'] = content;
  expect(await load.lesson('raides-1')).toEqual(content);
});
