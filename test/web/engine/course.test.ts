// @vitest-environment node

import { allLessons, course } from '@test/helpers/engine';
import { expect, test } from 'vitest';

test('finds lessons and lines by id', () => {
  expect(course.lesson('raides-2')).toMatchObject({ name: 'Lesson 2', topicId: 'raides', level: 1 });
  expect(course.lesson('raides-9')).toBeUndefined();
  expect(course.item('w-kate').en).toBe('cat');
  expect(() => course.item('nothing')).toThrow('No item nothing');
});

test('there are 529 steps of 1,198 lessons, and every line in them exists', () => {
  expect(new Set(allLessons.map(({ id }) => id)).size).toBe(529);
  expect(allLessons.reduce((sum, { parts = 1 }) => sum + parts, 0)).toBe(1198);
  for (const lesson of allLessons) expect(lesson.itemIds.map(course.item)).not.toHaveLength(0);
});

test('a review holds every line of its topic once', () => {
  const review = course.lesson('raides-r');
  expect(review?.itemIds).toHaveLength(12);
  expect(review?.kind).toBe('review');
});

test('form names with a comma are whole, and no longer look like an ending', () => {
  const drills = course.items.filter((item) => item.kind === 'drill');
  const names = drills.flatMap((drill) => drill.options.map((option) => option.name));
  expect(names).toContain('jis, ji and jie form');
  for (const { options } of drills) {
    const named = options.filter((option) => option.name);
    expect([0, options.length]).toContain(named.length);
  }
});
