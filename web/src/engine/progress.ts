import type { Course, LessonResult, LessonReward, StepProgress } from '@/app/services';
import type { ItemId, Lesson, LessonKind, Progress, Topic } from '@/types';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const MAX_HEARTS = 5;
export const HEART_EVERY = 30 * MINUTE;
export const LISTENING_PAUSE = HOUR;
const DEFAULT_GOAL = 20;

const XP = { lesson: 10, again: 5, hard: 20, practice: 10, perfect: 5 };

/** Days until an item is due again, by strength. */
const DAYS_BETWEEN = [0, 1, 2, 4, 8, 16] as const;
const MAX_STRENGTH = DAYS_BETWEEN.length - 1;
const WEAK_BELOW = 2;

export const blankProgress = (): Progress => ({
  version: 1,
  lessonsDone: {},
  partsDone: {},
  goldAt: {},
  xpByDay: {},
  dailyGoal: DEFAULT_GOAL,
  hearts: MAX_HEARTS,
  nextHeartAt: null,
  items: {},
  soundEffects: true,
  haptics: true,
  noListeningUntil: null,
  start: null,
  updatedAt: 0,
  revision: 0,
  learner: null,
});

/** The learner's own calendar day, "2026-12-29". */
export function dayOf(time: number, daysBefore = 0): string {
  const date = new Date(time);
  date.setDate(date.getDate() - daysBefore);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export const xpOn = (progress: Progress, day: string) => progress.xpByDay[day] ?? 0;

/** Days in a row with a finished lesson. Today only adds to it: the streak is safe until the day is over. */
export function streakAt(progress: Progress, now: number): number {
  let day = xpOn(progress, dayOf(now)) ? 0 : 1;
  let streak = 0;
  while (xpOn(progress, dayOf(now, day++))) streak++;
  return streak;
}

/** Gives back the hearts that have grown since the last look, and ends a listening pause that is over. */
export function catchUp(progress: Progress, now: number): Progress {
  let { hearts, nextHeartAt, noListeningUntil } = progress;
  if (hearts < MAX_HEARTS) {
    // A clock that was set back must not make the wait longer than one heart takes.
    nextHeartAt = Math.min(nextHeartAt ?? Number.POSITIVE_INFINITY, now + HEART_EVERY);
    while (hearts < MAX_HEARTS && now >= nextHeartAt) {
      hearts++;
      nextHeartAt += HEART_EVERY;
    }
  }
  if (hearts >= MAX_HEARTS) nextHeartAt = null;
  if (noListeningUntil !== null && noListeningUntil <= now) noListeningUntil = null;
  const same =
    hearts === progress.hearts &&
    nextHeartAt === progress.nextHeartAt &&
    noListeningUntil === progress.noListeningUntil;
  return same ? progress : { ...progress, hearts, nextHeartAt, noListeningUntil };
}

/** Spaced repetition: a right answer makes an item stronger and its next review later, a wrong one brings it back now. */
function learn(progress: Progress, itemId: ItemId, ok: boolean, now: number): Progress {
  const before = progress.items[itemId]?.strength ?? 0;
  const strength = Math.min(MAX_STRENGTH, Math.max(0, before + (ok ? 1 : -1)));
  // An hour early, so that a review done at the same time each day is never a little too soon.
  const dueAt = ok ? now + (DAYS_BETWEEN[strength] ?? 0) * DAY - HOUR : now;
  return { ...progress, items: { ...progress.items, [itemId]: { strength, dueAt } } };
}

export type Answer = { itemId: ItemId; ok: boolean; kind: LessonKind; repeat: boolean };

/** Only the first answer in a lesson says how well an item is known. A miss costs a heart every time, but not in practice. */
export function answer(progress: Progress, { itemId, ok, kind, repeat }: Answer, now: number): Progress {
  const current = catchUp(progress, now);
  const learnt = repeat ? current : learn(current, itemId, ok, now);
  if (ok || kind === 'practice') return learnt;
  return {
    ...learnt,
    hearts: Math.max(0, learnt.hearts - 1),
    nextHeartAt: learnt.nextHeartAt ?? now + HEART_EVERY,
  };
}

/** Finishing a lesson also opens and completes the ones before it in its topic, for learners who jump ahead. */
function completeLesson(progress: Progress, lessonId: string, course: Course): Progress {
  const lesson = course.lesson(lessonId);
  const topic = course.levels.flatMap((level) => level.topics).find(({ id }) => id === lesson?.topicId);
  const ids = topic ? topic.lessons.map(({ id }) => id) : [lessonId];
  const lessonsDone = { ...progress.lessonsDone };
  for (const id of ids.slice(0, ids.indexOf(lessonId))) lessonsDone[id] ??= 1;
  lessonsDone[lessonId] = (lessonsDone[lessonId] ?? 0) + 1;
  return { ...progress, lessonsDone };
}

export function finishLesson(
  progress: Progress,
  result: LessonResult,
  course: Course,
  now: number,
): { progress: Progress; reward: LessonReward } {
  const current = catchUp(progress, now);
  const today = dayOf(now);
  const before = xpOn(current, today);
  const perfect = result.mistakes === 0;
  const isPractice = result.kind === 'practice';
  const { lessonId, play } = result;
  const wasDone = isDone(current, lessonId);
  const isForGold = !!play?.isHard && !current.goldAt[lessonId];
  const turnedGold = isForGold && perfect;
  const again = wasDone ? XP.again : XP.lesson;
  const base = isPractice ? XP.practice : isForGold ? XP.hard : again;
  const xp = base + (perfect ? XP.perfect : 0);
  const rewarded = { ...current, xpByDay: { ...current.xpByDay, [today]: before + xp } };
  if (turnedGold) rewarded.goldAt = { ...current.goldAt, [lessonId]: now };
  const isLastPart = !play || play.part >= play.parts;
  const next = isPractice
    ? catchUp({ ...rewarded, hearts: Math.min(MAX_HEARTS, rewarded.hearts + 1) }, now)
    : isLastPart
      ? completeLesson(rewarded, lessonId, course)
      : { ...rewarded, partsDone: { ...current.partsDone, [lessonId]: play.part } };
  const finishedStep = !isPractice && isLastPart && !wasDone;
  const reward = { xp, perfect, turnedGold, finishedStep, firstToday: before === 0 };
  return { progress: next, reward: { ...reward, streak: streakAt(next, now) } };
}

/** Progress from the first version has no start, only lessons. */
export const hasStarted = ({ start, lessonsDone, partsDone }: Progress) =>
  !!start || Object.keys({ ...lessonsDone, ...partsDone }).length > 0;

export const isDone = (progress: Progress, lessonId: string) => !!progress.lessonsDone[lessonId];

export function stepProgress(progress: Progress, { id, parts = 1 }: Lesson): StepProgress {
  const done = isDone(progress, id);
  const partsDone = done ? parts : Math.min(progress.partsDone[id] ?? 0, parts - 1);
  return { partsDone, parts, isDone: done, isGold: !!progress.goldAt[id] };
}

export function isOpen(progress: Progress, lesson: Lesson, { lessons }: Topic): boolean {
  const position = lessons.findIndex(({ id }) => id === lesson.id);
  const previous = lessons[position - 1];
  return position === 0 || isDone(progress, lesson.id) || (!!previous && isDone(progress, previous.id));
}

/** Items the learner has met that are still in the course. */
const metItems = (progress: Progress, course: Course) =>
  course.items.flatMap(({ id }) => {
    const memory = progress.items[id];
    return memory ? [{ id, ...memory }] : [];
  });

/** The lines that have waited longest come first. */
export const dueItems = (progress: Progress, course: Course, now: number): ItemId[] =>
  metItems(progress, course)
    .filter(({ dueAt }) => dueAt <= now)
    .sort((a, b) => a.dueAt - b.dueAt)
    .map(({ id }) => id);

export const weakItems = (progress: Progress, course: Course): ItemId[] =>
  metItems(progress, course).flatMap(({ id, strength }) => (strength < WEAK_BELOW ? [id] : []));
