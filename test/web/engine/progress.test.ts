// @vitest-environment node

import { course } from '@test/helpers/engine';
import { describe, expect, test } from 'vitest';
import type { LessonResult } from '@/app/services';
import {
  answer,
  blankProgress,
  catchUp,
  dayOf,
  doneSteps,
  dueItems,
  finishLesson,
  HEART_EVERY,
  isOpen,
  stepProgress,
  streakAt,
  weakItems,
} from '@/engine/progress';
import type { Lesson, Progress, Topic } from '@/types';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = new Date(2026, 11, 29, 18, 30).getTime();

const progressWith = (changes: Partial<Progress>): Progress => ({ ...blankProgress(), ...changes });
const resultOf = (changes: Partial<LessonResult> = {}): LessonResult => ({
  lessonId: 'raides-1',
  kind: 'new',
  answers: [],
  mistakes: 0,
  seconds: 60,
  play: null,
  ...changes,
});
const finish = (progress: Progress, changes: Partial<LessonResult> = {}, now = NOW) =>
  finishLesson(progress, resultOf(changes), course, now);

describe('days and streaks', () => {
  test('a day is the local calendar day', () => {
    expect(dayOf(new Date(2026, 0, 1, 0, 5).getTime())).toBe('2026-01-01');
    expect(dayOf(new Date(2026, 2, 1, 23, 59).getTime(), 1)).toBe('2026-02-28');
  });

  test('today keeps a streak going, and yesterday still counts until midnight', () => {
    const until = (...daysAgo: number[]) =>
      progressWith({ xpByDay: Object.fromEntries(daysAgo.map((n) => [dayOf(NOW, n), 10])) });
    expect(streakAt(until(), NOW)).toBe(0);
    expect(streakAt(until(0, 1, 2), NOW)).toBe(3);
    expect(streakAt(until(1, 2), NOW)).toBe(2);
    expect(streakAt(until(2, 3), NOW)).toBe(0);
    expect(streakAt(until(0, 2), NOW)).toBe(1);
  });
});

describe('XP', () => {
  test('ten for a lesson, five for a repeat, five more without mistakes', () => {
    const first = finish(blankProgress(), { mistakes: 1 });
    expect(first.reward).toMatchObject({ xp: 10, perfect: false, firstToday: true, streak: 1 });
    const second = finish(first.progress);
    expect(second.reward).toMatchObject({ xp: 10, perfect: true, firstToday: false, streak: 1 });
    expect(finish(second.progress, { mistakes: 2 }).reward.xp).toBe(5);
    expect(second.progress.xpByDay).toEqual({ '2026-12-29': 20 });
  });

  test('ten for practice, every time', () => {
    const practice = { kind: 'practice', lessonId: 'practice', mistakes: 3 } as const;
    const once = finish(blankProgress(), practice);
    expect(once.reward.xp).toBe(10);
    expect(finish(once.progress, practice).reward.xp).toBe(10);
    expect(once.progress.lessonsDone).toEqual({});
  });
});

describe('the path', () => {
  const topic = course.levels[0]?.topics[0] as Topic;
  const [first, second] = topic.lessons as [Lesson, Lesson];
  const open = (progress: Progress) =>
    topic.lessons
      .filter((lesson) => isOpen(progress, doneSteps(progress, course), lesson, topic))
      .map(({ id }) => id);

  test('each step opens the next', () => {
    expect(open(blankProgress())).toEqual([first.id]);
    expect(open(finish(blankProgress()).progress)).toEqual([first.id, second.id]);
  });

  test('a started step stays open, also when the one before it is new', () => {
    expect(open(progressWith({ partsDone: { [second.id]: 1 } }))).toEqual([first.id, second.id]);
  });

  test('a step says how far it is', () => {
    const at = (progress: Partial<Progress>, lesson = first) => {
      const all = progressWith(progress);
      return stepProgress(all, doneSteps(all, course), lesson);
    };
    expect(at({})).toEqual({ partsDone: 0, parts: 3, isDone: false, isGold: false });
    expect(at({ partsDone: { [first.id]: 2 } })).toMatchObject({ partsDone: 2, isDone: false });
    expect(at({ lessonsDone: { [second.id]: 1 } })).toMatchObject({ partsDone: 3, isDone: true });
    expect(at({ lessonsDone: { [first.id]: 1 }, goldAt: { [first.id]: NOW } })).toMatchObject({
      isGold: true,
    });
    // It had more lessons when they started it.
    expect(at({ partsDone: { [first.id]: 4 } })).toMatchObject({ partsDone: 2, isDone: false });
  });

  test('a step counts as done when a later one of its topic is, without being noted', () => {
    const { progress } = finish(progressWith({ lessonsDone: { 'raides-1': 3 } }), { lessonId: 'raides-2' });
    expect(progress.lessonsDone).toEqual({ 'raides-1': 3, 'raides-2': 1 });
    expect([...doneSteps(progress, course)].sort()).toEqual(['raides-1', 'raides-2', 'raides-p1']);
  });

  test('the test finishes its whole topic, and nothing of the next', () => {
    const done = doneSteps(progressWith({ lessonsDone: { 'raides-r': 1 } }), course);
    expect(topic.lessons.every(({ id }) => done.has(id))).toBe(true);
    expect(done.size).toBe(topic.lessons.length);
  });
});

describe('hearts', () => {
  const miss = (progress: Progress, now = NOW, kind: 'new' | 'practice' = 'new') =>
    answer(progress, { itemId: 'w-kate', ok: false, kind, repeat: false }, now);

  test('a miss costs one, except in practice', () => {
    expect(miss(blankProgress())).toMatchObject({ hearts: 4, nextHeartAt: NOW + HEART_EVERY });
    expect(miss(blankProgress(), NOW, 'practice')).toMatchObject({ hearts: 5, nextHeartAt: null });
    expect(miss(progressWith({ hearts: 0, nextHeartAt: NOW + 1 })).hearts).toBe(0);
  });

  test('one grows back every half hour, counted from the first miss', () => {
    const two = miss(miss(blankProgress()), NOW + 10 * 60_000);
    expect(two.nextHeartAt).toBe(NOW + HEART_EVERY);
    expect(catchUp(two, NOW + HEART_EVERY - 1)).toBe(two);
    expect(catchUp(two, NOW + HEART_EVERY)).toMatchObject({ hearts: 4, nextHeartAt: NOW + 2 * HEART_EVERY });
    expect(catchUp(two, NOW + DAY)).toMatchObject({ hearts: 5, nextHeartAt: null });
  });

  test('practice wins one back', () => {
    const waiting = progressWith({ hearts: 3, nextHeartAt: NOW + 5 });
    const practice = { kind: 'practice' } as const;
    const four = finish(waiting, practice).progress;
    expect(four).toMatchObject({ hearts: 4, nextHeartAt: NOW + 5 });
    expect(finish(four, practice).progress).toMatchObject({ hearts: 5, nextHeartAt: null });
  });

  test('a missing or far too late time does not leave the learner waiting', () => {
    for (const nextHeartAt of [null, NOW + 10 * DAY])
      expect(catchUp(progressWith({ hearts: 1, nextHeartAt }), NOW).nextHeartAt).toBe(NOW + HEART_EVERY);
  });
});

describe('spaced repetition', () => {
  const say = (progress: Progress, ok: boolean, repeat = false) =>
    answer(progress, { itemId: 'w-kate', ok, kind: 'review', repeat }, NOW);

  test('right answers move the next review 1, 2, 4, 8 and 16 days away, less an hour', () => {
    let progress = blankProgress();
    const waits = [1, 2, 4, 8, 16, 16].map((days) => {
      progress = say(progress, true);
      return [(progress.items['w-kate']?.dueAt ?? 0) - NOW, days * DAY - HOUR];
    });
    for (const [actual, expected] of waits) expect(actual).toBe(expected);
    expect(progress.items['w-kate']?.strength).toBe(5);
  });

  test('a wrong answer makes an item weaker and due at once', () => {
    const progress = say(progressWith({ items: { 'w-kate': { strength: 2, dueAt: NOW + DAY } } }), false);
    expect(progress.items['w-kate']).toEqual({ strength: 1, dueAt: NOW });
    expect(dueItems(progress, course, NOW)).toEqual(['w-kate']);
    expect(weakItems(progress, course)).toEqual(['w-kate']);
    expect(say(say(progress, false), false).items['w-kate']?.strength).toBe(0);
  });

  test('the lines that have waited longest come first', () => {
    const items = {
      'w-kate': { strength: 1, dueAt: NOW - HOUR },
      'w-suo': { strength: 1, dueAt: NOW - DAY },
      'w-zuvis': { strength: 1, dueAt: NOW + HOUR },
    };
    expect(dueItems({ ...blankProgress(), items }, course, NOW)).toEqual(['w-suo', 'w-kate']);
  });

  test('a repeat in the same lesson only costs a heart', () => {
    const progress = say(blankProgress(), false);
    const repeated = say(progress, false, true);
    expect(repeated.items).toEqual(progress.items);
    expect(repeated.hearts).toBe(3);
  });

  test('lines that left the course are never due', () => {
    const progress = progressWith({ items: { gone: { strength: 0, dueAt: 0 } } });
    expect(dueItems(progress, course, NOW)).toEqual([]);
    expect(weakItems(progress, course)).toEqual([]);
  });
});
