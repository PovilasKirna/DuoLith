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
const DAYS_BETWEEN = [0, 1, 2, 4, 8, 16, 32, 64, 128, 256] as const;
export const MAX_STRENGTH = DAYS_BETWEEN.length - 1;
/** It can wait 16 days. */
export const STRONG = 5;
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

/** From 0 to 9, or null for an item they haven't met. */
export const strengthOf = (items: Progress['items'], itemId: ItemId): number | null =>
  items[itemId]?.strength ?? null;

export const isStrong = (items: Progress['items'], itemId: ItemId) =>
  (strengthOf(items, itemId) ?? 0) >= STRONG;

/** They said so, and haven't missed it since. It only comes up in the lessons of its own section. */
export const isKnown = (items: Progress['items'], itemId: ItemId) => !!items[itemId]?.knownAt;

/** The strength stays as it was, for when they take it back. An item that they haven't met stays unknown. */
export function setKnown(progress: Progress, itemId: ItemId, known: boolean, now: number): Progress {
  const { [itemId]: memory } = progress.items;
  if (!memory) return progress;
  const { knownAt: _, ...rest } = memory;
  return { ...progress, items: { ...progress.items, [itemId]: known ? { ...rest, knownAt: now } : rest } };
}

/**
 * Spaced repetition: a right answer makes an item stronger and its next review later, a wrong one brings it back now. A
 * strong item has to be due for that: ten right answers in one evening don't show what someone knows in half a year.
 */
function learn(progress: Progress, itemId: ItemId, ok: boolean, now: number): Progress {
  const before: Progress['items'][ItemId] = progress.items[itemId] ?? { strength: 0, dueAt: now };
  if (ok && before.strength >= STRONG && now < before.dueAt) return progress;
  const strength = Math.min(MAX_STRENGTH, before.strength + 1);
  const memory = ok
    ? // An hour early, so that a review done at the same time each day is never a little too soon.
      { ...before, strength, dueAt: now + (DAYS_BETWEEN[strength] ?? 0) * DAY - HOUR }
    : { strength: Math.max(0, Math.min(STRONG, before.strength) - 1), dueAt: now };
  return { ...progress, items: { ...progress.items, [itemId]: memory } };
}

export type Answer = { itemId: ItemId; ok: boolean; kind: LessonKind; repeat: boolean };

/**
 * Only the first answer in a lesson says how well an item is known, but any miss shows that a word they said they know has
 * to come back. A miss costs a heart every time, but not in practice.
 */
export function answer(progress: Progress, { itemId, ok, kind, repeat }: Answer, now: number): Progress {
  const current = catchUp(progress, now);
  const repeated = () => (ok ? current : setKnown(current, itemId, false, now));
  const learnt = repeat ? repeated() : learn(current, itemId, ok, now);
  if (ok || kind === 'practice') return learnt;
  return {
    ...learnt,
    hearts: Math.max(0, learnt.hearts - 1),
    nextHeartAt: learnt.nextHeartAt ?? now + HEART_EVERY,
  };
}

/**
 * A step also counts as done when a later one of its topic is: for learners who jump ahead, and for steps that were added
 * to a topic that they have finished.
 */
export function doneSteps({ lessonsDone }: Progress, course: Course): Set<string> {
  const done = new Set(Object.keys(lessonsDone));
  for (const { lessons } of course.levels.flatMap((level) => level.topics)) {
    const last = lessons.findLastIndex(({ id }) => done.has(id));
    for (const { id } of lessons.slice(0, last + 1)) done.add(id);
  }
  return done;
}

function complete(progress: Progress, id: string): Progress {
  const { [id]: _, ...partsDone } = progress.partsDone;
  const lessonsDone = { ...progress.lessonsDone, [id]: (progress.lessonsDone[id] ?? 0) + 1 };
  return { ...progress, lessonsDone, partsDone };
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
  const { lessonId: id, play } = result;
  const wasDone = doneSteps(current, course).has(id);
  // Another browser's clock can be ahead. The API has the same rule, for lessons that arrive late.
  const wasGold = (current.goldAt[id] ?? Number.POSITIVE_INFINITY) <= now;
  const isForGold = !!play?.isHard && !wasGold;
  const turnedGold = isForGold && perfect;
  const base = isPractice ? XP.practice : isForGold ? XP.hard : wasDone ? XP.again : XP.lesson;
  const xp = base + (perfect ? XP.perfect : 0);
  const rewarded = { ...current, xpByDay: { ...current.xpByDay, [today]: before + xp } };
  if (turnedGold) rewarded.goldAt = { ...current.goldAt, [id]: now };

  const isLast = !play || play.part >= play.parts;
  let next = rewarded;
  if (isPractice) next = catchUp({ ...rewarded, hearts: Math.min(MAX_HEARTS, rewarded.hearts + 1) }, now);
  else if (isLast) next = complete(rewarded, id);
  else if (!wasDone) {
    const part = Math.max(current.partsDone[id] ?? 0, play.part);
    next = { ...rewarded, partsDone: { ...current.partsDone, [id]: part } };
  }
  const finishedStep = !isPractice && isLast && !wasDone;
  const reward = {
    xp,
    perfect,
    firstToday: before === 0,
    streak: streakAt(next, now),
    turnedGold,
    finishedStep,
  };
  return { progress: next, reward };
}

/** Progress from the first version has no start, only lessons. */
export const hasStarted = ({
  start,
  lessonsDone,
  partsDone,
}: {
  start: object | null;
  lessonsDone: object;
  partsDone: object;
}) => !!start || Object.keys({ ...lessonsDone, ...partsDone }).length > 0;

/** @param done What `doneSteps` says. */
export function stepProgress(
  { partsDone, goldAt }: Progress,
  done: Set<string>,
  { id, parts = 1 }: Lesson,
): StepProgress {
  const isDone = done.has(id);
  // A step can have fewer lessons than it had when they started it, and the last one is still to come.
  const finished = isDone ? parts : Math.min(partsDone[id] ?? 0, parts - 1);
  return { partsDone: finished, parts, isDone, isGold: !!goldAt[id] };
}

/** @param done What `doneSteps` says. */
export function isOpen(
  { partsDone }: Progress,
  done: Set<string>,
  { id }: Lesson,
  { lessons }: Topic,
): boolean {
  const position = lessons.findIndex((lesson) => lesson.id === id);
  const previous = lessons[position - 1];
  return position === 0 || done.has(id) || !!partsDone[id] || (!!previous && done.has(previous.id));
}

/** Items the learner has met that are still in the course, without the ones they said they know. */
const learningItems = (progress: Progress, course: Course) =>
  course.items.flatMap(({ id }) => {
    const memory = progress.items[id];
    return memory && !memory.knownAt ? [{ id, ...memory }] : [];
  });

/** The lines that have waited longest come first. */
export const dueItems = (progress: Progress, course: Course, now: number): ItemId[] =>
  learningItems(progress, course)
    .filter(({ dueAt }) => dueAt <= now)
    .sort((a, b) => a.dueAt - b.dueAt)
    .map(({ id }) => id);

export const weakItems = (progress: Progress, course: Course): ItemId[] =>
  learningItems(progress, course).flatMap(({ id, strength }) => (strength < WEAK_BELOW ? [id] : []));
