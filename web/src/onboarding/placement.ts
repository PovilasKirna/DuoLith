import type { Course } from '@/app/services';
import type { Drill, Item, ItemId, Phrase, StepOf } from '@/types';

/*
 * The placement test starts at level 1 and climbs.
 * - Two right answers pass a level and two wrong ones end the test. That is at most three questions a level, and the
 *   learner starts at the level that stopped them.
 * - From level 4 on, a right answer to the first question is enough: by then at least six right answers lie behind it,
 *   and the test stays short for people who know a lot.
 * - After 12 questions the learner starts at the level they had reached. The top level is never tested.
 * - Two of a level's three questions are built from word tiles, the first one included, because choosing between three
 *   endings can be guessed.
 */
export const MAX_QUESTIONS = 12;
const QUICK_FROM = 4;

export type PlacementStep = StepOf<'meaning' | 'sentence' | 'ending'>;
export type PlacementQuestion = { level: number; step: PlacementStep };
export type PlacementAnswer = { itemId: ItemId; ok: boolean };
export type Placement = {
  /** Where the learner would start if the test ended now. */
  level: number;
  done: boolean;
  /** How many questions this level has had. */
  asked: number;
};

/** Works out where the test stands from the answers so far, in order. */
export function placementAfter(answers: PlacementAnswer[], topLevel: number): Placement {
  let level = 1;
  let right = 0;
  let wrong = 0;
  for (const { ok } of answers) {
    if (ok) right++;
    else wrong++;
    if (wrong === 2) return { level, done: true, asked: right + wrong };
    if (right === 2 || (level >= QUICK_FROM && wrong === 0)) {
      level++;
      right = wrong = 0;
    }
  }
  return { level, done: level >= topLevel || answers.length >= MAX_QUESTIONS, asked: right + wrong };
}

/** The next question, or null when the test is over. Nothing is asked twice. */
export function nextQuestion(
  course: Course,
  answers: PlacementAnswer[],
  random: () => number = Math.random,
): PlacementQuestion | null {
  const { level, done, asked } = placementAfter(answers, course.levels.length);
  if (done) return null;

  const used = new Set(answers.map((answer) => answer.itemId));
  const fresh = newItems(course, level).filter((item) => !used.has(item.id));
  const pick = <T>(list: T[]): T | undefined => list[Math.floor(random() * list.length)];

  const order =
    level % 2 ? (['meaning', 'ending', 'sentence'] as const) : (['sentence', 'ending', 'meaning'] as const);
  const type = order[asked];
  const drill = type === 'ending' && pick(fresh.filter(hasEndings));
  if (drill) {
    const options = shuffle(
      drill.options.map((option) => option.text),
      random,
    );
    return { level, step: { type: 'ending', itemId: drill.id, options } };
  }
  const phrase = pick(fresh.filter(isBuildable));
  if (!phrase) return null;
  return type === 'meaning'
    ? { level, step: { type, itemId: phrase.id, tiles: englishTiles(phrase, random) } }
    : { level, step: { type: 'sentence', itemId: phrase.id, tiles: lithuanianTiles(phrase, random) } };
}

/** The lines a level teaches that no lower level has taught. */
function newItems(course: Course, level: number): Item[] {
  const taughtAt = (wanted: (number: number) => boolean) =>
    new Set(
      course.levels.filter((l) => wanted(l.number)).flatMap((l) => l.topics.flatMap((t) => t.lessons.flat())),
    );
  const before = taughtAt((number) => number < level);
  return [...taughtAt((number) => number === level)]
    .filter((id) => !before.has(id))
    .map((id) => course.item(id));
}

const words = (text: string) =>
  text
    .replace(/[^\p{L}\p{N}\s’'-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

/** Letter drills have no names for their options, and they say nothing about a learner's level. */
const hasEndings = (item: Item): item is Drill =>
  item.kind === 'drill' && item.options.every((option) => option.name);

const isBuildable = (item: Item): item is Phrase => item.kind === 'phrase' && words(item.lt).length >= 3;

const LITHUANIAN_EXTRAS = ['kaina', 'medis', 'pyragas', 'sąskaita', 'namas'];
const ENGLISH_EXTRAS = ['price', 'tea', 'soup', 'card', 'tree', 'bill'];

function lithuanianTiles(phrase: Phrase, random: () => number): string[] {
  const answer = words(phrase.lt.toLowerCase());
  return withExtras(answer, phrase.decoys.length ? phrase.decoys : LITHUANIAN_EXTRAS, random);
}

function englishTiles(phrase: Phrase, random: () => number): string[] {
  const answer = words(phrase.en).map((word, i) =>
    i > 0 || /^I(’|$)/.test(word) ? word : word.toLowerCase(),
  );
  return withExtras(answer, ENGLISH_EXTRAS, random);
}

function withExtras(answer: string[], extras: string[], random: () => number): string[] {
  const spare = extras.filter((word) => !answer.includes(word));
  return shuffle([...answer, ...shuffle(spare, random).slice(0, 2)], random);
}

function shuffle<T>(list: T[], random: () => number): T[] {
  return list
    .map((value) => ({ value, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ value }) => value);
}
