// @vitest-environment node

import { allLessons, contextWith, course, playsOf, puseKeturiu, seeded } from '@test/helpers/engine';
import { fakeProgress, fakeSound } from '@test/helpers/fakes';
import { describe, expect, test } from 'vitest';
import { createCourse } from '@/engine/course';
import { splitDrill } from '@/engine/judge';
import { apart, buildSteps, type StepContext, stepContext, withoutListening } from '@/engine/steps';
import type { Lesson, Play, Step, StepType } from '@/types';

const lesson = (id: string) => course.lesson(id) as Lesson;
const needsListening = (step: Step) =>
  step.type === 'letter' || step.type === 'tapHear' || (step.type === 'typing' && step.heard);
const everything: [Lesson, Play][] = allLessons.flatMap((each) =>
  playsOf(each).map((now) => [each, now] as [Lesson, Play]),
);
/** A lesson that asks for all the lines of a New step. */
const ALL: Play = { part: 3, parts: 3, isHard: false };

describe('letters', () => {
  const letterSteps = (seed: number) =>
    ['raides-1', 'raides-2']
      .flatMap((id) => buildSteps(lesson(id), ALL, contextWith({ random: seeded(seed) })))
      .filter((step) => step.type === 'letter');

  test('a letter that can be heard gets four different letters, with its own among them', () => {
    for (let seed = 0; seed < 20; seed++) {
      const steps = letterSteps(seed);
      expect(new Set(steps.map((step) => step.itemId)).size).toBe(6);
      for (const { itemId, options } of steps) {
        const item = course.item(itemId);
        const answer = item.kind === 'drill' ? splitDrill(item).answer : '';
        expect(new Set(options).size).toBe(4);
        expect(options).toContain(answer);
      }
    }
  });

  test('no other letter sounds like the right one', () => {
    for (let seed = 0; seed < 20; seed++) {
      const hedgehog = letterSteps(seed).find((step) => step.itemId === 'l-ezys');
      expect(hedgehog?.options).toEqual(expect.arrayContaining(['y', 'i']));
      expect(hedgehog?.options).not.toContain('į');
    }
  });

  test('the fourth letter looks like the others', () => {
    const dog = letterSteps(3).find((step) => step.itemId === 'l-suo');
    expect(dog?.options.toSorted()).toEqual(['s', 'z', 'š', 'ž']);
  });

  test('without sound it is an ordinary drill', () => {
    const steps = buildSteps(lesson('raides-1'), ALL, contextWith({ canHear: () => false }));
    expect(steps.find((step) => 'itemId' in step && step.itemId === 'l-suo')).toMatchObject({
      type: 'ending',
      options: expect.arrayContaining(['š', 's', 'ž']),
    });
  });
});

describe('the same line twice', () => {
  const step = (itemId: string, nth: number): Step => ({ type: 'ending', itemId, options: [String(nth)] });

  test('something goes between, nothing is left out, and each line keeps its order', () => {
    // Every order of three lines with up to six exercises, where no line has too many for it to work.
    const orders = (length: number): string[][] =>
      length ? orders(length - 1).flatMap((order) => ['a', 'b', 'c'].map((id) => [...order, id])) : [[]];
    for (const order of [1, 2, 3, 4, 5, 6].flatMap(orders)) {
      const of = (steps: Step[], id: string) =>
        steps.filter((each) => each.type === 'ending' && each.itemId === id);
      const steps = order.map(step);
      if (['a', 'b', 'c'].some((id) => of(steps, id).length > Math.ceil(order.length / 2))) continue;
      const result = apart(steps);
      expect(result).toHaveLength(steps.length);
      for (const id of ['a', 'b', 'c']) expect(of(result, id)).toEqual(of(steps, id));
      const lines = result.map((each) => each.type === 'ending' && each.itemId);
      expect(lines.filter((id, i) => id === lines[i - 1])).toEqual([]);
    }
  });

  test('a sentence at the end of its lesson is still asked three times', () => {
    const steps = buildSteps(lesson('seima-1'), { part: 1, parts: 3, isHard: false }, contextWith({}));
    expect(steps.filter((each) => each.type !== 'match' && each.itemId === 's-cia')).toHaveLength(3);
  });
});

test('a long word that they have met is built from its syllables, while there are tiles', () => {
  const withIt = everything.filter(([each]) => each.itemIds.includes('2w-sasiuvinis'));
  const builtIn = (strength: number | null) => {
    const lessons = withIt.flatMap(([each, now]) =>
      [1, 2, 3, 4].flatMap((seed) =>
        buildSteps(each, now, contextWith({ random: seeded(seed), strengthOf: () => strength }))
          .filter((step) => step.type === 'syllables')
          .map((step) => `${step.itemId} in lesson ${now.part} of ${each.id}`),
      ),
    );
    return [...new Set(lessons)];
  };
  expect(builtIn(null)).toEqual([]);
  expect(builtIn(1)).toEqual([1, 2, 3].map((part) => `2w-sasiuvinis in lesson ${part} of klase-1`));
});

test('no lesson needs listening while it is paused', () => {
  for (const [each, now] of everything)
    expect(buildSteps(each, now, contextWith({ listeningPaused: true })).filter(needsListening)).toEqual([]);
});

test('heard sentences are sometimes built from tiles and sometimes typed', () => {
  const heard = everything
    .flatMap(([each, now], i) => buildSteps(each, now, contextWith({ random: seeded(i) })))
    .filter(needsListening);
  const count = (type: StepType) => heard.filter((step) => step.type === type).length;
  expect(count('tapHear')).toBeGreaterThan(50);
  expect(count('typing')).toBeGreaterThan(50);
});

test('the same random numbers give the same lesson', () => {
  const build = () =>
    buildSteps(lesson('raides-r'), { part: 1, parts: 1, isHard: true }, contextWith({ random: seeded(9) }));
  expect(build()).toEqual(build());
});

test('sentence tiles are lower case, with two words too many', () => {
  const steps = everything.flatMap(([each, now]) => buildSteps(each, now, contextWith()));
  for (const step of steps) {
    if (step.type !== 'sentence' && step.type !== 'tapHear') continue;
    expect(step.tiles.join(' ')).toBe(step.tiles.join(' ').toLowerCase());
    expect(step.tiles.length).toBe(course.item(step.itemId).lt.split(/\s+/).length + 2);
  }
});

test('practice asks up to nine lines, each of them once', () => {
  const practice = (count: number): Lesson => ({
    id: 'practice',
    name: 'Practice',
    kind: 'practice',
    itemIds: course.items.slice(0, count).map((item) => item.id),
    topicId: null,
    level: null,
  });
  const lines = (count: number) =>
    buildSteps(practice(count), null, contextWith()).map((step) => step.type !== 'match' && step.itemId);
  expect(new Set(lines(40)).size).toBe(9);
  expect(lines(40)).toHaveLength(9);
  expect(lines(1)).toHaveLength(1);
});

test('a number is heard, or read by someone who can’t listen now', () => {
  const own = createCourse({ levels: [], items: [puseKeturiu] });
  const practice: Lesson = { ...lesson('raides-1'), kind: 'practice', itemIds: [puseKeturiu.id] };
  const heard = (now: Partial<StepContext>) => {
    const [step] = buildSteps(practice, null, contextWith({ course: own, ...now }));
    expect(step?.type === 'number' && [...step.options].sort()).toEqual(['3:00', '3:30', '4:00', '4:30']);
    return step?.type === 'number' && step.heard;
  };
  expect(heard({})).toBe(true);
  expect(heard({ canHear: () => false })).toBe(false);
  expect(heard({ listeningPaused: true })).toBe(false);
  expect(heard({ listeningPaused: true, way: 'byEar' })).toBe(true);
});

test('listening practice is typed as heard, also while listening is paused', () => {
  const itemIds = course.items.flatMap((item) => (item.kind === 'phrase' ? [item.id] : [])).slice(0, 5);
  const listening: Lesson = { ...lesson('raides-1'), kind: 'practice', itemIds };
  const steps = buildSteps(listening, null, contextWith({ way: 'byEar', listeningPaused: true }));
  expect(steps).toHaveLength(5);
  for (const step of steps) expect(step).toMatchObject({ type: 'typing', heard: true });
});

test('known words of the topic join the words to match', () => {
  const pairs = (strength: number | null) =>
    buildSteps(lesson('raides-1'), ALL, contextWith({ strengthOf: () => strength })).find(
      (step) => step.type === 'match',
    )?.itemIds;
  expect(pairs(null)).toHaveLength(3);
  expect(pairs(0)).toHaveLength(5);
});

test('listening steps turn into reading and writing with the same options', () => {
  const tiles = ['ar', 'turite'];
  const options = ['s', 'š'];
  expect(withoutListening({ type: 'letter', itemId: 'a', options })).toEqual({
    type: 'ending',
    itemId: 'a',
    options,
  });
  expect(withoutListening({ type: 'tapHear', itemId: 'a', tiles })).toEqual({
    type: 'sentence',
    itemId: 'a',
    tiles,
  });
  expect(withoutListening({ type: 'typing', itemId: 'a', heard: true })).toEqual({
    type: 'typing',
    itemId: 'a',
    heard: false,
  });
});

test('a line that can wait longer is stronger, and one they never met has no strength', () => {
  const items = { 'w-kate': { strength: 9, dueAt: 0 }, 'w-suo': { strength: 5, dueAt: 0 } };
  const progress = fakeProgress({ items });
  const { strengthOf } = stepContext({ course, sound: fakeSound(), progress });
  expect([strengthOf('w-kate'), strengthOf('w-suo'), strengthOf('w-zuvis')]).toEqual([9, 5, null]);
});
