import { fakeCourse, fakeProgress, fakeSound } from '@test/helpers/fakes';
import { expect, test } from 'vitest';
import { practiceLesson } from '@/pages/practiceKinds';

const course = fakeCourse();
const learnt = course.items.map(({ id }) => id);
const words = course.items.filter(({ kind }) => kind === 'word').map(({ id }) => id);

test('cards are words they have met, first the ones that are due', () => {
  const items = Object.fromEntries(learnt.map((id) => [id, { strength: 1, dueAt: 1 }]));
  const due = [words.at(-1) as string, ...learnt.filter((id) => !words.includes(id))];
  const store = { ...fakeProgress({ items }), dueItems: due };
  const itemIds = practiceLesson('cards', { course, sound: fakeSound(), store })?.itemIds ?? [];
  expect(itemIds[0]).toBe(words.at(-1));
  expect(itemIds.length).toBe(Math.min(words.length, 12));
  expect(itemIds.filter((id) => !words.includes(id))).toEqual([]);
});

test('without a word there are no cards', () => {
  const store = fakeProgress({ items: { 'd-pienu': { strength: 1, dueAt: 1 } } });
  expect(practiceLesson('cards', { course, sound: fakeSound(), store })).toBeNull();
});
