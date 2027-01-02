import { expect, test } from 'vitest';
import { chosen, goOnAfter, readChoice } from '@/admin/choice';
import { line, saved, silent, topics } from './lines';

const letters = line('a', 'Ačiū', 'Thank you', 'raides');
const present = line('b', 'Tai yra dovana.', 'This is a present.');
const question = silent(line('c', 'Kada tavo gimtadienis?', 'When is your birthday?'));
const rain = line('d', 'Lyja.', 'It’s raining.', 'orai');
const course = { topics, entries: [letters, present, question, rain] };

const wrong = saved('1', 'b', 'sound', { isRight: false });
const stateOf = ({ id }: { id: string }) => ({
  sound: id === 'b' ? wrong : undefined,
  isWrong: id === 'b',
  isLeft: id === 'a' || id === 'c',
});
const soundOf = (hash: string) => (hash === 'sound-b' ? wrong : undefined);
const ids = (choice: Parameters<typeof chosen>[1]) =>
  chosen(course, choice, { stateOf, soundOf }).map(({ id }) => id);

test('an address gives a choice, and nonsense is left out', () => {
  expect(readChoice({ topic: 'raides', level: 1, show: 'sound', words: 7 })).toEqual({
    topic: 'raides',
    show: 'sound',
    words: '7',
  });
  expect(readChoice({ level: 2, show: 'left', words: '' })).toEqual({ level: 2 });
  expect(readChoice({ level: 'two', topic: 3, show: 'other', words: {} })).toEqual({});
});

test('what is left, sounds wrong, is without sound, or everything', () => {
  expect(ids({})).toEqual(['a', 'c']);
  expect(ids({ show: 'sound' })).toEqual(['b']);
  expect(ids({ show: 'text' })).toEqual([]);
  expect(ids({ show: 'silent' })).toEqual(['c']);
  expect(ids({ show: 'all' })).toEqual(['a', 'b', 'c', 'd']);
});

test('one that learners hear wrong stays there when there’s a new one to listen to', () => {
  const said = { stateOf: () => ({ isWrong: false, isLeft: true }), soundOf };
  expect(chosen(course, { show: 'sound' }, said).map(({ id }) => id)).toEqual(['b']);
});

test('a level, a topic, and the start of words in both languages', () => {
  expect(ids({ show: 'all', level: 1 })).toEqual(['a', 'b', 'c']);
  expect(ids({ show: 'all', topic: 'orai' })).toEqual(['d']);
  expect(ids({ show: 'all', words: 'aciu' })).toEqual(['a']);
  expect(ids({ show: 'all', words: 'Dov pres' })).toEqual(['b']);
  expect(ids({ show: 'all', words: 'ovana' })).toEqual([]);
});

test('it goes on after the last one, and then comes back to the ones before', () => {
  const order = (last: string | null) => goOnAfter(course, course.entries, last).map(({ id }) => id);
  expect(order('b')).toEqual(['c', 'd', 'a', 'b']);
  expect(order(null)).toEqual(['a', 'b', 'c', 'd']);
  expect(order('gone')).toEqual(['a', 'b', 'c', 'd']);
});
