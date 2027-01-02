// @vitest-environment node
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { createCourse } from '@/engine/course';
import { answer, blankProgress, dayOf, finishLesson, setKnown } from '@/engine/progress';
import type { ItemId, LessonKind, Progress } from '@/types';
import stepsOf from '../../../tools/steps.js';
import file from '../../progress-cases.json';

/* The C# rules have to pass the same cases: api/tests/Gandrius.Domain.Tests/Progress/SharedCasesTests.cs. */

type SharedCases = {
  /** Where the learner is. The C# rules don't need it, because they're given the day. */
  timeZone: string;
  topics: { id: string; lessons: ItemId[][] }[];
  answers: Case<Answered>[];
  known: Case<{ itemId: ItemId; isKnown: boolean; at: string }>[];
  finishedLessons: (Case<Finished> & { reward: Reward })[];
  /** What a learner has after these lessons, from the beginning. */
  histories: { name: string; events: Finished[]; ends: Changes }[];
};
type Case<Event> = { name: string; before: Changes; event: Event; changes: Changes };
/** What isn't mentioned is as in blank progress, or as it was before the event. */
type Changes = {
  lessonsDone?: Record<string, number>;
  partsDone?: Record<string, number>;
  goldAt?: Record<string, string>;
  xpByDay?: Record<string, number>;
  hearts?: { count: number; nextAt: string | null };
  items?: Record<ItemId, { strength: number; dueAt: string; knownAt?: string }>;
};
/** Practice and repeats are the exception, so they're only mentioned when they are true. */
type Answered = { itemId: ItemId; isRight: boolean; isPractice?: boolean; isRepeat?: boolean; at: string };
type Finished = {
  lessonId: string;
  isPractice?: boolean;
  mistakes: number;
  at: string;
  day: string;
  part?: number;
  parts?: number;
  isHard?: boolean;
};
type Reward = {
  xp: number;
  isPerfect: boolean;
  isFirstToday: boolean;
  streak: number;
  turnedGold?: boolean;
  finishedStep?: boolean;
};

// The type that TypeScript works out has every id and day in the file as a property.
const shared = file as unknown as SharedCases;
const neither = () => false;
const steps = stepsOf(
  shared.topics.map((topic) => ({ ...topic, level: 1 })),
  neither,
  neither,
);
const topics = shared.topics.map(({ id }, i) => {
  return { id, name: '', translation: '', grammar: '', lessons: steps[i] ?? [] };
});
const course = createCourse({ items: [], levels: [{ number: 1, name: '', topics }] });

// These rules take the learner's day from the clock of the device.
beforeAll(() => {
  vi.stubEnv('TZ', shared.timeZone);
});
afterAll(() => {
  vi.unstubAllEnvs();
});

const timeOf = (text: string | null) => (text === null ? null : Date.parse(text));

function apply(progress: Progress, { goldAt, hearts, items, ...same }: Changes): Progress {
  const memories = Object.entries(items ?? {}).map(([id, { strength, dueAt, knownAt }]) => {
    const known = knownAt && { knownAt: Date.parse(knownAt) };
    return [id, { strength, dueAt: Date.parse(dueAt), ...known }] as const;
  });
  return {
    ...progress,
    ...same,
    ...(goldAt && {
      goldAt: Object.fromEntries(Object.entries(goldAt).map(([id, at]) => [id, Date.parse(at)])),
    }),
    ...(hearts && { hearts: hearts.count, nextHeartAt: timeOf(hearts.nextAt) }),
    ...(items && { items: Object.fromEntries(memories) }),
  };
}

const kindOf = ({ isPractice }: { isPractice?: boolean }): LessonKind => (isPractice ? 'practice' : 'new');

test.each(shared.answers)('$name', ({ before, event, changes }) => {
  const progress = apply(blankProgress(), before);
  const { itemId, isRight: ok, isRepeat: repeat = false } = event;

  const after = answer(progress, { itemId, ok, kind: kindOf(event), repeat }, Date.parse(event.at));

  expect(after).toEqual(apply(progress, changes));
});

test.each(shared.known)('$name', ({ before, event, changes }) => {
  const progress = apply(blankProgress(), before);

  const after = setKnown(progress, event.itemId, event.isKnown, Date.parse(event.at));

  expect(after).toEqual(apply(progress, changes));
});

function finish(progress: Progress, event: Finished) {
  const { lessonId, mistakes, part, parts, isHard = false } = event;
  const play = part && parts ? { part, parts, isHard } : null;
  const result = { lessonId, kind: kindOf(event), mistakes, answers: [], seconds: 60, play };
  return finishLesson(progress, result, course, Date.parse(event.at));
}

test.each(shared.finishedLessons)('$name', ({ before, event, changes, reward }) => {
  const progress = apply(blankProgress(), before);

  const finished = finish(progress, event);

  expect(dayOf(Date.parse(event.at))).toBe(event.day);
  expect(finished.progress).toEqual(apply(progress, changes));
  expect(finished.reward).toEqual({
    xp: reward.xp,
    perfect: reward.isPerfect,
    firstToday: reward.isFirstToday,
    streak: reward.streak,
    turnedGold: reward.turnedGold ?? false,
    finishedStep: reward.finishedStep ?? false,
  });
});

test.each(shared.histories)('$name', ({ events, ends }) => {
  const progress = events.reduce((before, event) => finish(before, event).progress, blankProgress());

  expect(progress).toEqual(apply(blankProgress(), ends));
});
