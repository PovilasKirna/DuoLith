import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Schema } from '../../web/src/api/client';
import { createCourse } from '../../web/src/engine/course';
import type { CourseData } from '../../web/src/types';

/* The site still plays the course from a file. This proves that the API serves the same one, so it can take over. */

const course = createCourse(JSON.parse(readFileSync('web/src/content/course.json', 'utf8')) as CourseData);

test('the API serves every lesson that the site has', async ({ request }) => {
  const overview: Schema<'CourseOverview'> = await (await request.get('/api/course')).json();
  expect(overview.levels).toEqual(
    course.levels.map((level) => ({
      ...level,
      topics: level.topics.map((topic) => ({ ...topic, lessons: course.lessonsOf(topic) })),
    })),
  );

  const lessons = overview.levels.flatMap((level) => level.topics).flatMap((topic) => topic.lessons);
  await Promise.all(
    lessons.map(async (lesson) => {
      const response = await request.get(`/api/course/${overview.version}/lessons/${lesson.id}`);
      const content: Schema<'LessonContent'> = await response.json();
      expect(content.lesson, lesson.id).toEqual(lesson);
      expect(content.items, lesson.id).toEqual(lesson.itemIds.map(course.item));
      expect(content.wrongOptions, lesson.id).toEqual(content.wrongOptions.map(({ id }) => course.item(id)));
    }),
  );
});
