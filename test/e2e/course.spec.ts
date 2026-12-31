import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Schema } from '../../web/src/api/client';
import { createCourse } from '../../web/src/engine/course';
import { useNames } from '../../web/src/pages/endingNames';
import type { CourseData } from '../../web/src/types';

/* The site gets its course from the API. The other tests know it from a file, and this proves that both are the same. */

const course = createCourse(JSON.parse(readFileSync('web/src/content/course.json', 'utf8')) as CourseData);

/** What a drill trains comes from the rules in C#, so the file doesn't have it. */
const asInFile = (items: Schema<'Item'>[]) =>
  items.map((item) => {
    if (item.kind !== 'drill') return item;
    const { form, use, ...rest } = item;
    return rest;
  });

test('the API serves every lesson and topic in the file', async ({ request }) => {
  const overview: Schema<'CourseOverview'> = await (await request.get('/api/course')).json();
  expect(overview.levels).toEqual(course.levels);

  const everything = await request.get(`/api/course/${overview.version}/items`);
  expect(asInFile(((await everything.json()) as Schema<'CourseItems'>).items)).toEqual(course.items);

  const topics = overview.levels.flatMap((level) => level.topics);
  await Promise.all(
    topics.map(async (topic) => {
      const response = await request.get(`/api/course/${overview.version}/topics/${topic.id}`);
      const notes: Schema<'TopicNotes'> = await response.json();
      expect(notes.topic, topic.id).toEqual(topic);
      const taught = topic.lessons.filter(({ kind }) => kind === 'new');
      const ids = new Set(taught.flatMap((lesson) => lesson.itemIds));
      expect(asInFile(notes.items), topic.id).toEqual([...ids].map(course.item));
    }),
  );
  const lessons = topics.flatMap((topic) => topic.lessons);
  await Promise.all(
    lessons.map(async (lesson) => {
      const response = await request.get(`/api/course/${overview.version}/lessons/${lesson.id}`);
      const content: Schema<'LessonContent'> = await response.json();
      expect(content.lesson, lesson.id).toEqual(lesson);
      expect(asInFile(content.items), lesson.id).toEqual(lesson.itemIds.map(course.item));
      expect(content.wrongOptions, lesson.id).toEqual(content.wrongOptions.map(({ id }) => course.item(id)));
    }),
  );
});

test('learners can read about every use of a form', async ({ request }) => {
  const { version }: Schema<'CourseOverview'> = await (await request.get('/api/course')).json();
  const { items }: Schema<'CourseItems'> = await (await request.get(`/api/course/${version}/items`)).json();
  const uses = new Set(items.flatMap((item) => (item.kind === 'drill' && item.use) || []));
  expect([...uses].filter((use) => !useNames[use])).toEqual([]);
  expect(uses.size).toBeGreaterThan(30);
});
