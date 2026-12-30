// @vitest-environment node

import { allLessons, contextWith, course, seeded } from '@test/helpers/engine';
import { describe, expect, test } from 'vitest';
import { splitDrill } from '@/engine/judge';
import { buildSteps, withoutListening } from '@/engine/steps';
import type { Lesson, Step, StepType } from '@/types';

const lesson = (id: string) => course.lesson(id) as Lesson;
const needsListening = (step: Step) =>
  step.type === 'letter' || step.type === 'tapHear' || (step.type === 'typing' && step.heard);
const typesOf = (steps: Step[]) => steps.map((step) => step.type);

describe('letters', () => {
  const letterSteps = (seed: number) =>
    ['raides-1', 'raides-2']
      .flatMap((id) => buildSteps(lesson(id), contextWith({ random: seeded(seed) })))
      .filter((step) => step.type === 'letter');

  test('a letter that can be heard gets four different letters, with its own among them', () => {
    for (let seed = 0; seed < 20; seed++) {
      const steps = letterSteps(seed);
      expect(steps).toHaveLength(6);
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
    const steps = buildSteps(lesson('raides-1'), contextWith({ canHear: () => false }));
    expect(steps.find((step) => 'itemId' in step && step.itemId === 'l-suo')).toMatchObject({
      type: 'ending',
      options: expect.arrayContaining(['š', 's', 'ž']),
    });
  });
});

test('no lesson needs listening while it is paused', () => {
  for (const each of allLessons)
    expect(buildSteps(each, contextWith({ listeningPaused: true })).filter(needsListening)).toEqual([]);
});

test('heard sentences are sometimes built from tiles and sometimes typed', () => {
  const heard = allLessons
    .flatMap((each, i) => buildSteps(each, contextWith({ random: seeded(i) })))
    .filter(needsListening);
  const count = (type: StepType) => heard.filter((step) => step.type === type).length;
  expect(count('tapHear')).toBeGreaterThan(50);
  expect(count('typing')).toBeGreaterThan(50);
});

test('the same random numbers give the same lesson', () => {
  const build = () => buildSteps(lesson('raides-r'), contextWith({ random: seeded(9) }));
  expect(build()).toEqual(build());
});

test('sentence tiles are lower case, with two words too many', () => {
  const steps = allLessons.flatMap((each) => buildSteps(each, contextWith()));
  for (const step of steps) {
    if (step.type !== 'sentence' && step.type !== 'tapHear') continue;
    expect(step.tiles.join(' ')).toBe(step.tiles.join(' ').toLowerCase());
    expect(step.tiles.length).toBe(course.item(step.itemId).lt.split(/\s+/).length + 2);
  }
});

test('a practice has at most nine steps, and a review ten and a match', () => {
  const itemIds = course.items.slice(0, 40).map((item) => item.id);
  const practice: Lesson = {
    id: 'practice',
    name: 'Practice',
    kind: 'practice',
    itemIds,
    topicId: null,
    level: null,
  };
  expect(buildSteps(practice, contextWith())).toHaveLength(9);
  const reviews = allLessons
    .filter((each) => each.kind === 'review')
    .map((each) => buildSteps(each, contextWith()));
  expect(Math.max(...reviews.map((steps) => steps.length))).toBe(11);
  expect(reviews.some((steps) => typesOf(steps)[4] === 'match')).toBe(true);
});

test('known words of the topic join the match at the end of a lesson', () => {
  const pairs = (isKnown: () => boolean) =>
    buildSteps(lesson('raides-1'), contextWith({ isKnown })).find((step) => step.type === 'match')?.itemIds;
  expect(pairs(() => false)).toHaveLength(3);
  expect(pairs(() => true)).toHaveLength(5);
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
