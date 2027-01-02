// @vitest-environment node

import {
  atTheCafe,
  contextWith,
  gerti,
  phraseItem,
  puseKeturiu,
  seeded,
  suniMatoKate,
  wordItem,
} from '@test/helpers/engine';
import { describe, expect, test } from 'vitest';
import { createCourse } from '@/engine/course';
import { nextPlay, planLesson } from '@/engine/plan';
import { buildSteps, type StepContext, withoutListening } from '@/engine/steps';
import type { Drill, Item, ItemId, Lesson, LessonKind, Play } from '@/types';

/* Two sections, with everything that a step can have. The name of a line says where it comes from. */

const word = (id: ItemId) => wordItem(id, `žodis ${id}`, `word ${id}`);
const phrase = (id: ItemId) => ({ ...phraseItem(`Čia yra ${id}.`, `Here is ${id}.`), id });
const drill = (id: ItemId): Drill => ({
  kind: 'drill',
  id,
  lt: `Nam[as] ${id}.`,
  en: `A house ${id}.`,
  options: ['as', 'o', 'e'].map((text) => ({ text, name: `form ${text}` })),
  tip: 'Tip.',
  form: null,
  use: null,
  syllables: null,
});
const many = (count: number, name: string) => Array.from({ length: count }, (_, i) => `${name}${i + 1}`);
const kinds: [string, number, (id: ItemId) => Item][] = [
  ['before-w', 4, word],
  ['before-p', 6, phrase],
  ['one-w', 3, word],
  ['one-p', 1, phrase],
  ['one-d', 3, drill],
  ['one-s', 5, phrase],
  ['two-w', 2, word],
  ['two-p', 1, phrase],
  ['two-d', 1, drill],
  ['two-dt', 1, (id) => ({ ...gerti, id })],
  ['two-dr', 1, (id) => ({ ...suniMatoKate, id })],
  ['two-dn', 1, (id) => ({ ...puseKeturiu, id })],
  ['two-s', 10, phrase],
  ['old-w', 5, word],
  ['later-w', 4, word],
];
const items = kinds.flatMap(([name, count, make]) => many(count, name).map(make));
const lines = (...names: string[]) =>
  names.flatMap((name) => items.map(({ id }) => id).filter((id) => id.startsWith(name)));

const step = (id: string, kind: LessonKind, parts: number, itemIds: ItemId[]): Lesson => {
  const topicId = id.split('-')[0] ?? null;
  return { id, name: kind, kind, parts, itemIds, topicId, level: 1 };
};
const steps = {
  one: step('now-1', 'new', 4, lines('one-w', 'one-p', 'one-d')),
  practice: step('now-p1', 'variations', 3, lines('one-s', 'one-d')),
  reminder: step('now-b', 'reminder', 2, lines('before')),
  two: step('now-2', 'new', 3, lines('two-w', 'two-p', 'two-d')),
  practiceTwo: step('now-p2', 'variations', 4, lines('two-s', 'two-d', 'one-s', 'one-d')),
  test: step('now-r', 'review', 1, lines('one', 'two')),
};
const topic = (id: string, lessons: Lesson[]) => ({ id, name: id, translation: id, grammar: '', lessons });
const course = createCourse({
  items,
  levels: [
    {
      number: 1,
      name: 'One',
      topics: [
        topic('old', [step('old-1', 'new', 3, lines('old'))]),
        topic('before', [step('before-1', 'new', 3, lines('before'))]),
        topic('now', Object.values(steps)),
        topic('later', [step('later-1', 'new', 3, lines('later'))]),
      ],
    },
  ],
});

const play = (part: number, parts: number, isHard = false): Play => ({ part, parts, isHard });
const plan = (lesson: Lesson, now: Play, context: Partial<StepContext> = {}) =>
  planLesson(lesson, now, contextWith({ course, ...context })).lines;
const from = (ids: ItemId[], ...names: string[]) =>
  ids.filter((id) => names.some((name) => id.startsWith(name)));

describe('which lesson comes now', () => {
  const at = (partsDone: number, isDone = false) => ({ partsDone, parts: 3, isDone, isGold: false });

  test('the one after those that are finished, and the last one when the step is done', () => {
    expect(nextPlay(steps.practice, at(0), false)).toEqual(play(1, 3));
    expect(nextPlay(steps.practice, at(2), false)).toEqual(play(3, 3));
    expect(nextPlay(steps.practice, at(3, true), false)).toEqual(play(3, 3));
  });

  test('only the last one can be hard, and a test always is', () => {
    expect(nextPlay(steps.practice, at(1), true)?.isHard).toBe(false);
    expect(nextPlay(steps.practice, at(2), true)?.isHard).toBe(true);
    expect(nextPlay(steps.practice, at(3, true), true)?.isHard).toBe(true);
    expect(nextPlay(steps.test, { ...at(0), parts: 1 }, false)).toEqual(play(1, 1, true));
  });

  test('practice is no part of a step', () => {
    expect(nextPlay({ ...steps.one, kind: 'practice' }, at(0), true)).toBeNull();
  });
});

describe('New', () => {
  const { itemIds } = steps.one;

  test('has the first half, then the other half with some of the first, then all', () => {
    expect(plan(steps.one, play(1, 4))).toEqual(itemIds.slice(0, 4));
    const second = plan(steps.one, play(2, 4));
    expect(second.slice(0, 3)).toEqual(itemIds.slice(4));
    expect(second.slice(3)).toHaveLength(3);
    expect(itemIds.slice(0, 4)).toEqual(expect.arrayContaining(second.slice(3)));
    for (const part of [3, 4]) expect(plan(steps.one, play(part, 4))).toEqual(itemIds);
  });

  test('has everything when it is only one lesson, as in an older course', () => {
    expect(plan(steps.one, play(1, 1))).toEqual(itemIds);
  });

  test('gives less help in each lesson', () => {
    const help = [1, 2, 3, 4].map(
      (part) => planLesson(steps.one, play(part, 4), contextWith({ course })).help,
    );
    expect(help).toEqual(['meet', 'meet', 'build', 'write']);
  });
});

describe('Reminder', () => {
  test('brings the section before, weakest first', () => {
    const strong = lines('before').slice(0, 2);
    const chosen = plan(steps.reminder, play(1, 2), { strengthOf: (id) => (strong.includes(id) ? 4 : 1) });
    expect(chosen).toHaveLength(8);
    expect(from(chosen, 'before')).toHaveLength(8);
    for (const id of strong) expect(chosen).not.toContain(id);
  });

  test('leaves out what they said they know, unless hardly anything else is left', () => {
    const known = lines('before').slice(0, 2);
    const chosen = plan(steps.reminder, play(1, 2), { isKnown: (id) => known.includes(id) });
    for (const id of known) expect(chosen).not.toContain(id);

    const [last = ''] = lines('before');
    const few = plan(steps.reminder, play(1, 2), { isKnown: (id) => id !== last });
    expect(few).toHaveLength(5);
    expect(few).toContain(last);
  });

  test('has up to three older lines that are due, and none that are newer', () => {
    const chosen = plan(steps.reminder, play(1, 2), { dueItems: lines('one', 'later', 'before', 'old') });
    expect(chosen).toHaveLength(8);
    expect(from(chosen, 'old')).toEqual(['old-w1', 'old-w2', 'old-w3']);
    expect(from(chosen, 'one')).toEqual([]);
  });
});

describe('Practice', () => {
  test('has its own sentences and the drills of the step before it', () => {
    const chosen = plan(steps.practice, play(1, 3));
    expect(chosen.toSorted()).toEqual(lines('one-d', 'one-s').toSorted());
  });

  test('asks every sentence once before any comes again', () => {
    const met = new Set<ItemId>();
    for (const part of [1, 2, 3]) {
      const chosen = plan(steps.practiceTwo, play(part, 4), { strengthOf: (id) => (met.has(id) ? 1 : null) });
      const sentences = from(chosen, 'two-s');
      const isFirstRound = lines('two-s').some((id) => !met.has(id));
      if (isFirstRound && met.size + sentences.length <= 10)
        for (const id of sentences) expect(met).not.toContain(id);
      for (const id of sentences) met.add(id);
    }
    expect(met.size).toBe(10);
  });

  test('from the second one on, about a third comes from the ones before', () => {
    const chosen = plan(steps.practiceTwo, play(1, 4));
    expect(chosen).toHaveLength(8);
    expect(from(chosen, 'one')).toHaveLength(3);
  });
});

describe('the hard lesson', () => {
  test('is about twice as long, and has lines from earlier steps of the section', () => {
    for (const lesson of [steps.two, steps.practiceTwo, steps.reminder]) {
      const parts = lesson.parts ?? 1;
      const now = play(parts, parts, true);
      expect(from(plan(lesson, now), 'one').length, lesson.id).toBeGreaterThanOrEqual(3);
      const length = buildSteps(lesson, now, contextWith({ course })).length;
      expect(length, lesson.id).toBeGreaterThan(11);
      expect(length, lesson.id).toBeLessThan(17);
    }
  });

  test('the test has every line of the section, and as many Practice sentences', () => {
    const lesson = { ...steps.test, itemIds: lines('one', 'two') };
    const chosen = plan(lesson, play(1, 1, true));
    expect(chosen).toEqual(
      expect.arrayContaining(lines('one-w', 'one-p', 'one-d', 'two-w', 'two-p', 'two-d')),
    );
    expect(from(chosen, 'one-s', 'two-s')).toHaveLength(5);

    const asked = buildSteps(lesson, play(1, 1, true), contextWith({ course, random: seeded(4) }));
    expect(asked).toHaveLength(15);
    const all = asked.flatMap((each) => (each.type === 'match' ? each.itemIds : [each.itemId]));
    expect(all).toEqual(expect.arrayContaining(lines('one-w', 'two-w', 'one-d', 'two-d')));
  });

  test('has no tiles but those of a table, and asks in writing while listening is paused', () => {
    for (const lesson of Object.values(steps)) {
      const now = play(lesson.parts ?? 1, lesson.parts ?? 1, true);
      const types = (listeningPaused: boolean) =>
        buildSteps(lesson, now, contextWith({ course, listeningPaused }));
      for (const paused of [true, false])
        for (const each of types(paused)) if (each.type !== 'table') expect(each).not.toHaveProperty('tiles');
      const heard = (paused: boolean) => types(paused).filter((each) => each.type === 'typing' && each.heard);
      expect(heard(false).length, lesson.id).toBeGreaterThan(0);
      expect(heard(true), lesson.id).toEqual([]);
    }
  });
});

describe('a talk', () => {
  const inPractice: Lesson = { ...steps.practice, itemIds: [...lines('one-d', 'one-s'), atTheCafe.id] };
  const inTest: Lesson = { ...steps.test, itemIds: [...steps.test.itemIds, atTheCafe.id] };
  const old = step('old-p1', 'variations', 2, [atTheCafe.id]);
  const topics = [
    topic('old', [old]),
    topic('now', [steps.one, inPractice, steps.reminder, steps.two, steps.practiceTwo, inTest]),
  ];
  const withTalk = createCourse({
    items: [...items, atTheCafe],
    levels: [{ number: 1, name: 'One', topics }],
  });
  const asked = (lesson: Lesson, now: Play | null, context: Partial<StepContext> = {}) =>
    buildSteps(lesson, now, contextWith({ course: withTalk, ...context }));
  const isTalk = ({ type }: { type: string }) => type === 'talk' || type === 'reply';

  test('is the last exercise of a Practice, in the place of another one', () => {
    for (const part of [1, 2, 3]) {
      const all = asked(inPractice, play(part, 3));
      expect(all).toHaveLength(8);
      expect(all.findIndex(isTalk)).toBe(7);
    }
    expect(asked(steps.practice, play(1, 3))).toHaveLength(8);
  });

  test('asks another question each time, and has its text only the first time', () => {
    const last = (part: number) => asked(inPractice, play(part, 3)).at(-1);
    const { questions } = atTheCafe;
    expect(last(1)).toMatchObject({ type: 'talk', question: 0, way: 'along' });
    expect(last(2)).toMatchObject({ type: 'reply', question: 1, way: 'heard' });
    expect(last(3)).toMatchObject({ type: 'talk', question: 0, way: 'heard' });
    const { answer = '', wrong = [] } = questions[1] ?? {};
    expect(last(2)).toMatchObject({ options: expect.arrayContaining([answer, ...wrong]) });
  });

  test('comes last in the test too, which asks for the reply', () => {
    const all = asked(inTest, play(1, 1, true));
    expect(all.filter(isTalk)).toEqual([all.at(-1)]);
    expect(all.at(-1)).toMatchObject({ type: 'reply', question: 1, way: 'heard' });
  });

  test('comes back in a Reminder when it is due, and never in the steps of the section after its own', () => {
    const due = { dueItems: [atTheCafe.id, ...lines('one')] };
    const all = asked(steps.reminder, play(1, 2), due);
    expect(all).toHaveLength(8);
    expect(all.at(-1)).toMatchObject({ itemId: atTheCafe.id, way: 'heard' });
    expect(asked(steps.reminder, play(1, 2)).some(isTalk)).toBe(false);
    for (const lesson of [steps.two, steps.practiceTwo])
      expect(asked(lesson, play(3, 3, true), due).some(isTalk), lesson.id).toBe(false);
  });

  test('comes once on the Practise page, also when there are more, or nothing else', () => {
    const practice = (itemIds: ItemId[]): Lesson => ({
      ...steps.one,
      id: 'practice',
      kind: 'practice',
      itemIds,
    });
    const another = { ...atTheCafe, id: 'another' };
    const course = createCourse({ items: [...items, atTheCafe, another], levels: [] });
    const both = practice([another.id, ...lines('one-s'), atTheCafe.id]);
    const all = asked(both, null, { course });
    expect(all.filter(isTalk)).toHaveLength(1);
    expect(all.at(-1)).toMatchObject({ itemId: another.id });
    expect(asked(practice([atTheCafe.id]), null, { course })).toHaveLength(1);
  });

  test('is in writing for someone who can’t listen, or when a line has no recording', () => {
    for (const context of [{ listeningPaused: true }, { canHear: () => false }])
      expect(asked(inPractice, play(1, 3), context).at(-1)).toMatchObject({ type: 'talk', way: 'written' });
    const heard = asked(inPractice, play(2, 3)).at(-1);
    expect(heard && withoutListening(heard)).toEqual({ ...heard, way: 'written' });
  });
});
