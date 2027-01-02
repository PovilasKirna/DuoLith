import type { Course, ProgressStore, Sound } from '@/app/services';
import art from '@/content/art.json';
import type {
  Drill,
  Item,
  ItemId,
  Lesson,
  Pair,
  Phrase,
  Play,
  SaidNumber,
  Step,
  Table,
  Talk,
  Word,
} from '@/types';
import { splitDrill } from './judge';
import { type Help, planLesson } from './plan';
import { isKnown, strengthOf } from './progress';
import { type Random, shuffle } from './random';
import { syllablesOf, syllableTiles } from './syllables';
import { tableGaps } from './tables';
import { englishTiles, lithuanianTiles, lithuanianWords } from './tiles';

/**
 * A practice with only one exercise: every phrase is typed as heard, or every word is a card to turn over. Practice by
 * ear was asked for, so it goes before `listeningPaused`.
 */
export type PracticeWay = 'byEar' | 'onCards';

export type StepContext = {
  course: Course;
  /** What came with the lesson as wrong answers. Without it, as in practice, they come from the whole course. */
  wrongOptions?: Item[];
  /** Whether a line can be played, and says exactly what is written. */
  canHear(id: ItemId): boolean;
  listeningPaused: boolean;
  way?: PracticeWay;
  /** Strength 0 to 9, or null for a line that the learner has never met. */
  strengthOf(id: ItemId): number | null;
  /** They said that they know it. */
  isKnown(id: ItemId): boolean;
  /** Lines to repeat, the one that has waited longest first. */
  dueItems: ItemId[];
  /** The drawing of a word, for telling drawings apart. */
  drawing(id: ItemId): string | undefined;
  random: Random;
};

const drawings: Record<ItemId, string | undefined> = art;

/** The usual context, from the app's services. */
export function stepContext(
  { course, sound, progress }: { course: Course; sound: Sound; progress: ProgressStore },
  now = Date.now(),
  random: Random = Math.random,
): StepContext {
  return {
    course,
    canHear: (id) => sound.canHear(id) && !sound.saysMore(id),
    listeningPaused: (progress.progress.noListeningUntil ?? 0) > now,
    strengthOf: (id) => strengthOf(progress.progress.items, id),
    isKnown: (id) => isKnown(progress.progress.items, id),
    dueItems: progress.dueItems,
    drawing: (id) => drawings[id],
    random,
  };
}

const MATCH_PAIRS = 5;
const MATCH_AT = 4;
const LETTER_OPTIONS = 4;
const MIN_SYLLABLES = 3;

const LOOK_ALIKES = ['sšzž', 'cč', 'eėę', 'iįy', 'uųū', 'aą'].map((letters) => [...letters]);
/** Letters that sound the same, or can: ear alone can't choose between them. */
const SAME_SOUND = ['įy', 'ųū', 'eę', 'aą'].map((letters) => [...letters]);
const VOWELS = new Set('aąeėęiįyouųū');

/** Letter drills name none of their options; endings always have the name of their form. */
export const isLetterDrill = (drill: Drill) => drill.options.every((option) => !option.name);

/**
 * Four letters: the drill's own, then ones that look like the answer, like the other options, or are the same sort.
 * Never one that sounds like the answer, because the question is "Which letter do you hear?"
 */
function letterOptions(drill: Drill, random: Random): string[] {
  const { answer } = splitDrill(drill);
  const own = drill.options.map((option) => option.text);
  const alike = [answer, ...own].flatMap((letter) => {
    const family = LOOK_ALIKES.find((letters) => letters.includes(letter)) ?? [];
    return shuffle(family, random);
  });
  const sameSort = LOOK_ALIKES.flat().filter((letter) => VOWELS.has(letter) === VOWELS.has(answer));
  const twins = SAME_SOUND.find((letters) => letters.includes(answer)) ?? [];
  const letters = new Set([answer, ...own, ...alike, ...shuffle(sameSort, random)]);
  const clear = [...letters].filter((letter) => letter === answer || !twins.includes(letter));
  return shuffle(clear.slice(0, LETTER_OPTIONS), random);
}

/**
 * The same line in two exercises after each other would give the second one away. So another one goes between them.
 * They only change places where they have to, and none is left out if there's enough to go between.
 */
export function apart(steps: Step[]): Step[] {
  const lineOf = (step: Step) => (step.type === 'match' ? null : step.itemId);
  const left = [...steps];
  const ordered: Step[] = [];
  while (left.length) {
    const last = ordered.at(-1);
    const canFollow = left.filter((step) => !last || lineOf(step) === null || lineOf(step) !== lineOf(last));
    /** With more left of this line than of all others, there wouldn't be enough to go between later. */
    const mustBeNow = (step: Step) =>
      left.filter((other) => lineOf(other) === lineOf(step)).length * 2 > left.length;
    const next = canFollow.find(mustBeNow) ?? canFollow[0];
    if (!next) break;
    ordered.push(next);
    left.splice(left.indexOf(next), 1);
  }
  return ordered;
}

/** The exercises of one lesson of a step. `play` says which lesson, and is null for practice. */
export function buildSteps(lesson: Lesson, play: Play | null, context: StepContext): Step[] {
  if (context.way === 'onCards') return lesson.itemIds.map((itemId) => ({ type: 'card', itemId }));
  const { course, random, drawing, strengthOf } = context;
  const byEar = context.way === 'byEar';
  const mix = <T>(list: readonly T[]) => shuffle(list, random);
  const canHear = (id: ItemId) => (byEar || !context.listeningPaused) && context.canHear(id);

  const { lines, talk, help, count } = planLesson(lesson, play, context);
  const items = lines.map(course.item);
  const isWord = (item: Item): item is Word => item.kind === 'word';
  const words = items.filter(isWord);
  const nearWords = [
    ...new Set([...items, ...lesson.itemIds.map(course.item), ...(context.wrongOptions ?? course.items)]),
  ].filter(isWord);
  const nearDrawn = nearWords.filter((word) => drawing(word.id));

  /** Up to `count` words from the list, none meaning the same as another or as `word`. */
  const others = (word: Word, from: Word[], count: number) => {
    const meanings = new Set([word.en]);
    const picked: Word[] = [];
    for (const other of from) {
      if (picked.length === count) break;
      if (meanings.has(other.en)) continue;
      meanings.add(other.en);
      picked.push(other);
    }
    return picked;
  };
  const optionsWith = (word: Word, wrong: Word[]) => mix([word, ...wrong].map((option) => option.id));

  const wordStep = (word: Word): Step => {
    const wrong = others(word, [...mix(nearWords.slice(0, 14)), ...nearWords], 2);
    return { type: 'word', itemId: word.id, options: optionsWith(word, wrong) };
  };
  const pictureStep = (word: Word): Step => {
    const different = nearDrawn.filter((other) => drawing(other.id) !== drawing(word.id));
    const wrong = mix(others(word, different, 6)).slice(0, 3);
    return { type: 'picture', itemId: word.id, options: optionsWith(word, wrong) };
  };
  const meaningStep = (phrase: Phrase): Step => ({
    type: 'meaning',
    itemId: phrase.id,
    tiles: englishTiles(phrase, random),
  });
  const typingStep = (phrase: Phrase, heard: boolean): Step => ({
    type: 'typing',
    itemId: phrase.id,
    heard: heard && canHear(phrase.id),
  });
  /** One or two words are typed, since tiles would give them away. */
  const tilesStep = (phrase: Phrase, heard: boolean): Step => {
    if (lithuanianWords(phrase).length < 3) return typingStep(phrase, heard);
    const type = heard && canHear(phrase.id) ? 'tapHear' : 'sentence';
    return { type, itemId: phrase.id, tiles: lithuanianTiles(phrase, random) };
  };
  const heardStep = (phrase: Phrase) => (random() < 0.5 ? typingStep(phrase, true) : tilesStep(phrase, true));
  const drillStep = (drill: Drill): Step =>
    isLetterDrill(drill) && canHear(drill.id)
      ? { type: 'letter', itemId: drill.id, options: letterOptions(drill, random) }
      : { type: 'ending', itemId: drill.id, options: mix(drill.options.map((option) => option.text)) };

  const tableStep = (table: Table): Step => ({
    type: 'table',
    itemId: table.id,
    ...tableGaps(table, random),
  });

  const pairStep = (pair: Pair): Step => ({
    type: 'pair',
    itemId: pair.id,
    options: mix([pair.en, pair.swapped]),
  });

  const numberStep = (number: SaidNumber): Step => ({
    type: 'number',
    itemId: number.id,
    options: mix([number.shows, ...number.decoys]),
    heard: canHear(number.id),
  });

  /** Practice asks its questions in turn, and a test asks for the reply. Anywhere else it can be any of them. */
  const questionOf = ({ questions }: Talk) => {
    if (lesson.kind === 'variations' && play) return (play.part - 1) % questions.length;
    if (lesson.kind === 'review') return questions.findIndex(({ replyTo }) => replyTo !== null);
    return Math.floor(random() * questions.length);
  };
  const talkSteps = (item?: Item): Step[] => {
    if (item?.kind !== 'talk') return [];
    const question = questionOf(item);
    const asked = item.questions[question];
    if (!asked) return [];
    const isFirstTime = lesson.kind === 'variations' && play?.part === 1;
    return [
      {
        type: asked.replyTo === null ? 'talk' : 'reply',
        itemId: item.id,
        question,
        options: mix([asked.answer, ...asked.wrong]),
        way: !canHear(item.id) ? 'written' : isFirstTime ? 'along' : 'heard',
      },
    ];
  };

  const phraseSteps: Record<Help, (phrase: Phrase) => Step[]> = {
    meet: (phrase) => [
      meaningStep(phrase),
      tilesStep(phrase, false),
      ...(canHear(phrase.id) ? [heardStep(phrase)] : []),
    ],
    build: (phrase) => [
      tilesStep(phrase, false),
      canHear(phrase.id) ? heardStep(phrase) : meaningStep(phrase),
    ],
    write: (phrase) => [typingStep(phrase, true), tilesStep(phrase, false)],
    none: (phrase) => [typingStep(phrase, false), typingStep(phrase, true)],
  };
  /** A long word that they've met, in the lessons that still give tiles. */
  const isBuilt = (word: Word) =>
    lesson.kind === 'new' &&
    (help === 'meet' || help === 'build') &&
    strengthOf(word.id) !== null &&
    syllablesOf(word).length >= MIN_SYLLABLES;
  /** How to ask for a line: the first time, the second time, and so on. Every other phrase begins with the last. */
  const waysToAsk = (item: Item, position: number): Step[] => {
    if (item.kind === 'talk') return talkSteps(item);
    if (item.kind === 'drill') return [drillStep(item), drillStep(item)];
    if (item.kind === 'table') return [tableStep(item), tableStep(item)];
    if (item.kind === 'pair') return [pairStep(item), pairStep(item)];
    if (item.kind === 'number') return [numberStep(item), numberStep(item)];
    if (item.kind === 'phrase') {
      if (byEar) return [typingStep(item, true)];
      const ways = phraseSteps[help](item);
      return help !== 'meet' && position % 2 ? ways.reverse() : ways;
    }
    // A picture where there is one, with every third word asked in writing first for variety.
    const [inWriting, picture] = [wordStep(item), drawing(item.id) ? pictureStep(item) : wordStep(item)];
    if (isBuilt(item))
      return [{ type: 'syllables', itemId: item.id, tiles: syllableTiles(item, random) }, picture];
    return position % 3 === 2 ? [inWriting, picture] : [picture, inWriting];
  };

  /** Two words that mean the same can't be told apart, so only the first one is used. */
  const pairs = (from: Word[]) => {
    const [first, ...rest] = from;
    return first ? [first, ...others(first, rest, MATCH_PAIRS - 1)].map((word) => word.id) : [];
  };
  const known = lesson.kind === 'new' ? nearWords.filter((word) => strengthOf(word.id) !== null) : [];
  const matched = play && words.length ? pairs([...new Set([...words, ...known])]) : [];
  const match: Step[] = matched.length > 2 ? [{ type: 'match', itemIds: matched }] : [];

  // A test asks each word once, so not also the ones to match.
  const asked = items.filter(
    (item) => lesson.kind !== 'review' || !match.length || !matched.includes(item.id),
  );
  const ways = asked.map(waysToAsk);
  const rounds = [0, 1, 2].map((n) => {
    // A hard lesson is long, so in a small step its lines come once more.
    const round = ways.flatMap((way) => way[help === 'none' ? n % way.length : n] ?? []);
    // New lines are met in the order of the course: a word before the sentence that it's in.
    return help === 'meet' ? round : mix(round);
  });
  const steps = rounds.flat().slice(0, Math.max(asked.length, count - match.length));
  steps.splice(MATCH_AT, 0, ...match);
  return [...apart(steps), ...talkSteps(talk === undefined ? undefined : course.item(talk))];
}

/** The same exercise for someone who can't listen now. */
export function withoutListening(step: Step): Step {
  if (step.type === 'letter') return { ...step, type: 'ending' };
  if (step.type === 'tapHear') return { ...step, type: 'sentence' };
  if (step.type === 'typing' || step.type === 'number') return { ...step, heard: false };
  if (step.type === 'talk' || step.type === 'reply') return { ...step, way: 'written' };
  return step;
}

/** Every line that an exercise looks up. The other options can come from outside the lesson. */
export function itemsIn(step: Step): ItemId[] {
  if (step.type === 'match') return step.itemIds;
  if (step.type === 'picture' || step.type === 'word') return [step.itemId, ...step.options];
  return [step.itemId];
}
