import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { CourseData } from '../../web/src/types';
import { listen, playLesson } from './learner';

/*
 * Plays the first lesson of every step in the real app. The one of a test has every line of its section, without help.
 * test/web/engine/lessons.test.ts looks at all the other lessons. Split it with --shard.
 */

const { levels } = JSON.parse(readFileSync('web/src/content/course.json', 'utf8')) as CourseData;
const topics = levels.flatMap((level) => level.topics);

test.describe.configure({ mode: 'parallel' });
for (const { id, lessons } of topics)
  test(id, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await listen(page);
    for (const lesson of lessons) {
      await page.goto(`/lesson/${lesson.id}`);
      await playLesson(page);
      await expect(page.getByRole('heading', { name: 'Puiku!' })).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
