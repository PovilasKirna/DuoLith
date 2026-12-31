import type { Course, ProgressStore, Sound } from '@/app/services';
import { isKnown, strengthOf } from '@/engine/progress';
import { shuffle } from '@/engine/random';
import type { PracticeWay } from '@/engine/steps';
import { formOf, isTraining } from '@/engine/training';
import type { DrillForm, Item, ItemId, Lesson } from '@/types';

/**
 * What the last part of /practice/... can be: lines that are due, lines missed lately, typing phrases by ear, words on
 * cards, or anything learnt so far to win back a heart.
 */
export const practiceKinds = ['review', 'weak', 'listening', 'cards', 'hearts'] as const;
export type PracticeKind = (typeof practiceKinds)[number];

export const isPracticeKind = (kind: string): kind is PracticeKind =>
  (practiceKinds as readonly string[]).includes(kind);

export const practiceWay: Partial<Record<PracticeKind, PracticeWay>> = {
  listening: 'byEar',
  cards: 'onCards',
};

type Services = { course: Course; sound: Sound; store: ProgressStore };

/** Every learnt line that a kind of practice can ask for, without the ones that they said they know. The Practise page counts them; a session takes a few. */
export function practiceItems(kind: PracticeKind, { course, sound, store }: Services): ItemId[] {
  if (kind === 'review') return store.dueItems;
  if (kind === 'weak') return store.weakItems;
  return course.items
    .filter(({ id }) => store.progress.items[id] && !isKnown(store.progress.items, id))
    .filter((item) => kind !== 'cards' || item.kind === 'word')
    .filter(
      (item) => kind !== 'listening' || (byEar(item) && sound.canHear(item.id) && !sound.saysMore(item.id)),
    )
    .map((item) => item.id);
}

const byEar = (item: Item) => item.kind === 'phrase' || item.kind === 'number';

const LINES = 9;
/** A card is quicker than an exercise. */
const CARDS = 12;
/** With fewer, the same word would have to come twice in a row. */
const FEWEST = 5;

/** One session of a kind of practice, or null when there is nothing to practise yet. */
export function practiceLesson(kind: PracticeKind, services: Services): Lesson | null {
  const items = practiceItems(kind, services);
  if (!items.length) return null;
  // Reviews go in the order the lines became due; for the rest, a new mix each time.
  if (kind === 'review') return practiceOf(items.slice(0, LINES));
  const mixed = shuffle(items, Math.random);
  if (kind !== 'cards') return practiceOf(mixed.slice(0, LINES));
  const isDue = new Set(services.store.dueItems);
  return practiceOf(
    [...mixed.filter((id) => isDue.has(id)), ...mixed.filter((id) => !isDue.has(id))].slice(0, CARDS),
  );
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
  return withOthers([wordId, ...shuffle(saidIn.filter(learnt), Math.random)], allLearnt, store);
}

/** The weakest lines of a case or a time that they have met, and a few others when those are few. */
export function endingPractice(form: DrillForm, { course, store }: Omit<Services, 'sound'>): Lesson | null {
  const { items } = store.progress;
  const learnt = course.items.filter(({ id }) => items[id]);
  const own = shuffle(
    learnt.filter((item) => isTraining(item) && formOf(item) === form).map(({ id }) => id),
    Math.random,
  ).sort((a, b) => (strengthOf(items, a) ?? 0) - (strengthOf(items, b) ?? 0));
  if (!own.length) return null;
  return withOthers(
    own,
    learnt.map(({ id }) => id),
    store,
  );
}

function withOthers(wanted: ItemId[], allLearnt: ItemId[], store: ProgressStore): Lesson {
  const own = wanted.slice(0, LINES);
  const learning = allLearnt.filter((id) => !isKnown(store.progress.items, id));
  const others = [...store.dueItems, ...shuffle(learning, Math.random)];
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
