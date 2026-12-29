import { expect, test } from 'vitest';
import { course } from '@/engine/test-helpers';
import { currentLesson, homeLevel, lessonsIn } from './coursePath';

const among =
  (...ids: string[]) =>
  (id: string) =>
    ids.includes(id);
const [first] = course.levels;
if (!first) throw new Error('No levels');
const lessons = lessonsIn(course, first);
const all = lessons.map(({ id }) => id);

test('the current lesson follows the last finished one, also after a jump', () => {
  expect(currentLesson(lessons, among())?.id).toBe('raides-1');
  expect(currentLesson(lessons, among('raides-1'))?.id).toBe('raides-2');
  expect(currentLesson(lessons, among('raides-1', 'seima-1'))?.id).toBe('seima-2');
});

test('at the end of a level, the lessons that were skipped come next', () => {
  expect(currentLesson(lessons, among(...all.slice(3)))?.id).toBe(all[0]);
  expect(currentLesson(lessons, among(...all))).toBeNull();
});

test('a finished level leads to the next one', () => {
  expect(homeLevel(course, among())).toBe(1);
  expect(homeLevel(course, among(...all.slice(1)))).toBe(1);
  expect(homeLevel(course, among(...all))).toBe(2);
  const everything = course.levels.flatMap((level) => lessonsIn(course, level)).map(({ id }) => id);
  expect(homeLevel(course, among(...everything))).toBe(7);
});
