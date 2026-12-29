import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { CourseData } from '../../web/src/types';
import { listen, playLesson } from './learner';

/* Plays every lesson and review of the course in the real app. Split it with --shard. */

const { levels } = JSON.parse(readFileSync('web/src/content/course.json', 'utf8')) as CourseData;
const topics = levels.flatMap((level) => level.topics);

test.describe.configure({ mode: 'parallel' });
for (const { id, lessons } of topics)
  test(id, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await listen(page);
    for (const part of [...lessons.keys()].map((i) => `${i + 1}`).concat('r')) {
      await page.goto(`/lesson/${id}-${part}`);
      await playLesson(page);
      await expect(page.getByRole('heading', { name: 'Puiku!' })).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
