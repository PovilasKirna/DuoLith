// @vitest-environment node
import { expect, test } from 'vitest';
import { loadCourse } from './course';
import { allLessons, course } from './test-helpers';

test('lessons keep the ids that progress is stored under', async () => {
  const loaded = await loadCourse();
  const letters = loaded.levels[0]?.topics[0];
  expect(letters && loaded.lessonsOf(letters).map(({ id }) => id)).toEqual([
    'raides-1',
    'raides-2',
    'raides-r',
  ]);
  expect(loaded.lesson('raides-2')).toMatchObject({
    name: 'Lesson 2',
    kind: 'new',
    topicId: 'raides',
    level: 1,
  });
  expect(loaded.lesson('raides-9')).toBeUndefined();
  expect(() => loaded.item('nothing')).toThrow('No item nothing');
});

test('there are 265 lessons, and every line in them exists', () => {
  expect(new Set(allLessons.map(({ id }) => id)).size).toBe(265);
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
