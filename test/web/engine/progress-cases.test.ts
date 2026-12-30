// @vitest-environment node
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { createCourse } from '@/engine/course';
import { answer, blankProgress, dayOf, finishLesson } from '@/engine/progress';
import type { ItemId, Lesson, LessonKind, Progress } from '@/types';
import file from '../../progress-cases.json';

/* The C# rules have to pass the same cases: api/tests/Gandrius.Domain.Tests/Progress/SharedCasesTests.cs. */

type SharedCases = {
  /** Where the learner is. The C# rules don't need it, because they're given the day. */
  timeZone: string;
  topics: { id: string; lessons: ItemId[][] }[];
  answers: Case<Answered>[];
  finishedLessons: (Case<Finished> & { reward: Reward })[];
};
type Case<Event> = { name: string; before: Changes; event: Event; changes: Changes };
/** What isn't mentioned is as in blank progress, or as it was before the event. */
type Changes = {
  lessonsDone?: Record<string, number>;
  xpByDay?: Record<string, number>;
  hearts?: { count: number; nextAt: string | null };
  items?: Record<ItemId, { strength: number; dueAt: string }>;
};
/** Practice and repeats are the exception, so they're only mentioned when they are true. */
type Answered = { itemId: ItemId; isRight: boolean; isPractice?: boolean; isRepeat?: boolean; at: string };
type Finished = { lessonId: string; isPractice?: boolean; mistakes: number; at: string; day: string };
type Reward = { xp: number; isPerfect: boolean; isFirstToday: boolean; streak: number };

// The type that TypeScript works out has every id and day in the file as a property.
const shared = file as unknown as SharedCases;
/** Named the way the API names them: raides-1, raides-2 and raides-r. */
const lessonsOf = (topicId: string, lessons: ItemId[][]): Lesson[] =>
  [...lessons.map((_, i) => `${i + 1}`), 'r'].map((part, i) => {
    const kind = part === 'r' ? 'review' : 'new';
    return {
      id: `${topicId}-${part}`,
      name: '',
      kind,
      itemIds: lessons[i] ?? lessons.flat(),
      topicId,
      level: 1,
    };
  });
const topics = shared.topics.map(({ id, lessons }) => {
  return { id, name: '', translation: '', grammar: '', lessons: lessonsOf(id, lessons) };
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

function apply(progress: Progress, { lessonsDone, xpByDay, hearts, items }: Changes): Progress {
  const memories = Object.entries(items ?? {}).map(([id, { strength, dueAt }]) => {
    return [id, { strength, dueAt: Date.parse(dueAt) }] as const;
  });
  return {
    ...progress,
    ...(lessonsDone && { lessonsDone }),
    ...(xpByDay && { xpByDay }),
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

test.each(shared.finishedLessons)('$name', ({ before, event, changes, reward }) => {
  const progress = apply(blankProgress(), before);
  const { lessonId, mistakes } = event;
  const now = Date.parse(event.at);

  const result = { lessonId, kind: kindOf(event), mistakes, answers: [], seconds: 60, play: null };
  const finished = finishLesson(progress, result, course, now);

  expect(dayOf(now)).toBe(event.day);
  expect(finished.progress).toEqual(apply(progress, changes));
  expect(finished.reward).toMatchObject({
    xp: reward.xp,
    perfect: reward.isPerfect,
    firstToday: reward.isFirstToday,
    streak: reward.streak,
  });
});
