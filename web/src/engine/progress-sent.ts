import type { components } from '@/api/schema';
import type { Progress } from '@/types';
import { startFrom } from './progress-saved';

/* Progress in the form that the server sends and takes. */

type Schemas = components['schemas'];
export type Snapshot = Schemas['ProgressSnapshot'];
export type SentProgress = Schemas['SentProgress'];
export type SentImport = Schemas['SentImport'];

/** The last time that has four digits for its year. */
const LAST_TIME = Date.UTC(9999, 11, 31);

/** Storage can hold any number, and the server refuses times that aren't possible. */
export const isoTime = (time: number) =>
  new Date(Math.min(LAST_TIME, Math.max(0, Math.round(time)))).toISOString();

const whole = (value: number, max: number) => Math.min(max, Math.max(1, Math.round(value)));

export function settingsOf({ dailyGoal, soundEffects, haptics, start }: Progress): Schemas['Settings'] {
  return {
    dailyGoal: whole(dailyGoal, 1000),
    soundEffects,
    haptics,
    start: start && { reason: start.reason, level: whole(start.level, 100) },
  };
}

const isId = (text: string) => text.length <= 100 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(text);
const isDay = (text: string) => {
  const date = new Date(`${text}T00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(`${text}T`);
};

function pick<From, To>(
  from: Record<string, From>,
  isKey: (key: string) => boolean,
  map: (value: From) => To,
) {
  const kept = Object.entries(from).filter(([key]) => isKey(key));
  return Object.fromEntries(kept.map(([key, value]) => [key, map(value)]));
}

/** For progress that the server has never seen. It leaves out what the server would refuse. */
export const progressToImport = (progress: Progress): SentProgress => ({
  hearts: progress.hearts,
  nextHeartAt: progress.nextHeartAt === null ? null : isoTime(progress.nextHeartAt),
  lessonsDone: pick(progress.lessonsDone, isId, (times) => whole(times, 1_000_000)),
  partsDone: pick(progress.partsDone, isId, (parts) => whole(parts, 100)),
  goldAt: pick(progress.goldAt, isId, isoTime),
  xpByDay: pick(progress.xpByDay, isDay, (xp) => whole(xp, 1_000_000)),
  items: pick(progress.items, isId, ({ strength, dueAt, knownAt }) => ({
    strength,
    dueAt: isoTime(dueAt),
    ...(knownAt && { knownAt: isoTime(knownAt) }),
  })),
  settings: settingsOf(progress),
});

/** What the server says, and what only this browser knows. */
export const progressFrom = (snapshot: Snapshot, current: Progress): Progress => ({
  ...current,
  revision: snapshot.revision,
  learner: snapshot.learner,
  hearts: snapshot.hearts,
  nextHeartAt: snapshot.nextHeartAt === null ? null : Date.parse(snapshot.nextHeartAt),
  lessonsDone: snapshot.lessonsDone,
  partsDone: snapshot.partsDone,
  goldAt: pick(snapshot.goldAt, () => true, Date.parse),
  xpByDay: snapshot.xpByDay,
  items: pick(
    snapshot.items,
    () => true,
    ({ strength, dueAt, knownAt }) => ({
      strength,
      dueAt: Date.parse(dueAt),
      ...(knownAt && { knownAt: Date.parse(knownAt) }),
    }),
  ),
  ...snapshot.settings,
  start: startFrom(snapshot.settings.start),
});
