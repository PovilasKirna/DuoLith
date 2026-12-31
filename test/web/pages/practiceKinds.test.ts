import { gerti } from '@test/helpers/engine';
import { fakeCourse, fakeProgress, fakeSound } from '@test/helpers/fakes';
import { expect, test } from 'vitest';
import { createCourse } from '@/engine/course';
import { endingPractice, practiceItems, practiceLesson, wordPractice } from '@/pages/practiceKinds';
import type { Progress } from '@/types';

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

test('practice of a time has its tables too', () => {
  const store = fakeProgress({ items: { [gerti.id]: { strength: 1, dueAt: 1 } } });
  const own = createCourse({ levels: [], items: [gerti] });
  const practice = endingPractice('present', { course: own, store });
  expect(practice?.itemIds).toEqual([gerti.id]);
});

test('no practice asks for a word that they know, only the one from its own page', () => {
  const [known = '', ...others] = words;
  const items: Progress['items'] = Object.fromEntries(words.map((id) => [id, { strength: 1, dueAt: 1 }]));
  items[known] = { strength: 1, dueAt: 1, knownAt: 1 };
  const services = { course, sound: fakeSound(), store: fakeProgress({ items }) };
  expect(practiceItems('cards', services)).toEqual(others);
  expect(practiceItems('hearts', services)).toEqual(others);
  expect(wordPractice(known, [], services)?.itemIds).toContain(known);
  for (let i = 0; i < 20; i++)
    expect(wordPractice(others[0] ?? '', [], services)?.itemIds).not.toContain(known);
});

test('listening leaves out a line whose recording says more, because it would be shown in writing', () => {
  const [first = '', ...others] = course.items.filter(({ kind }) => kind === 'phrase').map(({ id }) => id);
  const items = Object.fromEntries(learnt.map((id) => [id, { strength: 1, dueAt: 1 }]));
  const saysMore = (id: string) => (id === first ? { says: 'katė, katės', meaning: 'cat, cats' } : null);
  const services = { course, sound: { ...fakeSound(), saysMore }, store: fakeProgress({ items }) };
  expect(practiceItems('listening', services)).toEqual(others);
});
