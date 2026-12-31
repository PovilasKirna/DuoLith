import type { Course, ProgressStore, Sound } from '@/app/services';
import { shuffle } from '@/engine/random';
import { isLetterDrill } from '@/engine/steps';
import type { ItemId, Lesson } from '@/types';

/**
 * What the last part of /practice/... can be: lines that are due, lines missed lately, endings only, typing phrases
 * by ear, or anything learnt so far to win back a heart.
 */
export const practiceKinds = ['review', 'weak', 'endings', 'listening', 'hearts'] as const;
export type PracticeKind = (typeof practiceKinds)[number];

export const isPracticeKind = (kind: string): kind is PracticeKind =>
  (practiceKinds as readonly string[]).includes(kind);

type Services = { course: Course; sound: Sound; store: ProgressStore };

/** Every learnt line that a kind of practice can ask for. The Practise page counts them; a session takes a few. */
export function practiceItems(kind: PracticeKind, { course, sound, store }: Services): ItemId[] {
  if (kind === 'review') return store.dueItems;
  if (kind === 'weak') return store.weakItems;
  return course.items
    .filter((item) => store.progress.items[item.id])
    .filter((item) => kind !== 'endings' || (item.kind === 'drill' && !isLetterDrill(item)))
    .filter((item) => kind !== 'listening' || (item.kind === 'phrase' && sound.canHear(item.id)))
    .map((item) => item.id);
}

const LINES = 9;
/** With fewer, the same word would have to come twice in a row. */
const FEWEST = 5;

/** One session of a kind of practice, or null when there is nothing to practise yet. */
export function practiceLesson(kind: PracticeKind, services: Services): Lesson | null {
  const items = practiceItems(kind, services);
  if (!items.length) return null;
  // Reviews go in the order the lines became due; for the rest, a new mix each time.
  const itemIds = (kind === 'review' ? items : shuffle(items, Math.random)).slice(0, LINES);
  return practiceOf(itemIds);
}

/** A word with the learnt lines that say it, and a few others to go between when those are few. */
export function wordPractice(
  wordId: ItemId,
  saidIn: ItemId[],
  { course, store }: Omit<Services, 'sound'>,
): Lesson | null {
  const allLearnt = course.items.map((item) => item.id).filter((id) => store.progress.items[id]);
  const learnt = (id: ItemId) => allLearnt.includes(id);
  if (!learnt(wordId)) return null;
  const own = [wordId, ...shuffle(saidIn.filter(learnt), Math.random)].slice(0, LINES);
  const others = [...store.dueItems, ...shuffle(allLearnt, Math.random)];
  return practiceOf([...new Set([...own, ...others])].slice(0, Math.max(own.length, FEWEST)));
}

const practiceOf = (itemIds: ItemId[]): Lesson => ({
  id: 'practice',
  name: 'Practice',
  kind: 'practice',
  itemIds,
  topicId: null,
  level: null,
});
