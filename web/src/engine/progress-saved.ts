import type { LearningReason, Progress } from '@/types';
import { blankProgress, MAX_HEARTS } from './progress';

/* Reading what a browser has kept. Anything may be missing or damaged, so each part is checked by itself. */

type Fields = Record<string, unknown>;

const fields = (value: unknown): Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Fields) : {};
const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;
const timeOrNull = (value: unknown) => (positive(value) ? value : null);
const counts = (value: unknown): Record<string, number> =>
  Object.fromEntries(
    Object.entries(fields(value)).filter((entry): entry is [string, number] => positive(entry[1])),
  );

function heartsFrom(value: unknown) {
  const isCount = typeof value === 'number' && Number.isInteger(value) && value >= 0;
  return isCount ? Math.min(MAX_HEARTS, value) : MAX_HEARTS;
}

/** This version goes up to 5. A later one can have saved more, and an earlier one can be open next to it. */
const HIGHEST_LATER = 9;

function itemsFrom(value: unknown, strengthKey: string, dueKey: string): Progress['items'] {
  const items: Progress['items'] = {};
  for (const [id, saved] of Object.entries(fields(value))) {
    const { [strengthKey]: strength, [dueKey]: due } = fields(saved);
    if (
      typeof strength !== 'number' ||
      !Number.isInteger(strength) ||
      strength < 0 ||
      strength > HIGHEST_LATER
    )
      continue;
    items[id] = { strength, dueAt: positive(due) ? due : 0 };
  }
  return items;
}

const REASONS: readonly unknown[] = [
  'family',
  'living',
  'work',
  'travel',
  'curious',
] satisfies LearningReason[];

export function startFrom(value: unknown): Progress['start'] {
  const { reason, level } = fields(value);
  const known = REASONS.includes(reason) && positive(level) && Number.isInteger(level);
  return known ? { reason: reason as LearningReason, level } : null;
}

function parse(text: string): Fields | null {
  try {
    const value: unknown = JSON.parse(text);
    const found = fields(value);
    return found === value ? found : null;
  } catch {
    return null;
  }
}

/** Null when nothing can be read. */
export function readSaved(text: string): Progress | null {
  const saved = parse(text);
  if (!saved) return null;
  const blank = blankProgress();
  return {
    version: 1,
    lessonsDone: counts(saved.lessonsDone),
    partsDone: counts(saved.partsDone),
    goldAt: counts(saved.goldAt),
    xpByDay: counts(saved.xpByDay),
    dailyGoal: positive(saved.dailyGoal) ? saved.dailyGoal : blank.dailyGoal,
    hearts: heartsFrom(saved.hearts),
    nextHeartAt: timeOrNull(saved.nextHeartAt),
    items: itemsFrom(saved.items, 'strength', 'dueAt'),
    soundEffects: saved.soundEffects !== false,
    haptics: saved.haptics !== false,
    noListeningUntil: timeOrNull(saved.noListeningUntil),
    start: startFrom(saved.start),
    updatedAt: timeOrNull(saved.updatedAt) ?? 0,
    revision: positive(saved.revision) ? saved.revision : 0,
    learner: typeof saved.learner === 'string' ? saved.learner : null,
  };
}

/** Progress from the first version of the app, which used short names. */
export function readFirstVersion(text: string): Progress | null {
  const saved = parse(text);
  if (!saved) return null;
  const blank = blankProgress();
  return {
    ...blank,
    lessonsDone: counts(saved.done),
    xpByDay: counts(saved.days),
    dailyGoal: positive(saved.goal) ? saved.goal : blank.dailyGoal,
    hearts: heartsFrom(saved.hearts),
    nextHeartAt: timeOrNull(saved.healAt),
    items: itemsFrom(saved.items, 's', 'due'),
    soundEffects: saved.sound !== false,
    updatedAt: timeOrNull(saved.at) ?? 0,
  };
}
