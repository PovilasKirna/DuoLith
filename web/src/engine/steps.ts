import type { Course, ProgressStore, Sound } from '@/app/services';
import art from '@/content/art.json';
import type { Drill, Item, ItemId, Lesson, Phrase, Step, Word } from '@/types';
import { splitDrill } from './judge';
import { type Random, shuffle } from './random';
import { normalise, plain, wordsOf } from './text';

export type StepContext = {
  course: Course;
  /** Whether a line can be played, and says exactly what is written. */
  canHear(id: ItemId): boolean;
  listeningPaused: boolean;
  /** Whether the learner has met an item before. */
  isKnown(id: ItemId): boolean;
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
    isKnown: (id) => id in progress.progress.items,
    drawing: (id) => drawings[id],
    random,
  };
}

const SPARE_LITHUANIAN = ['kaina', 'medis', 'pyragas', 'sąskaita', 'namas'];
const SPARE_ENGLISH = ['price', 'tea', 'soup', 'card', 'tree', 'bill'];
const REVIEW_STEPS = 10;
const PRACTICE_STEPS = 9;
const MATCH_PAIRS = 5;
const LETTER_OPTIONS = 4;

const LOOK_ALIKES = ['sšzž', 'cč', 'eėę', 'iįy', 'uųū', 'aą'].map((letters) => [...letters]);
/** Letters that sound the same, or can: ear alone can't choose between them. */
const SAME_SOUND = ['įy', 'ųū', 'eę', 'aą'].map((letters) => [...letters]);
const VOWELS = new Set('aąeėęiįyouųū');

/** Letter drills name none of their options; endings always have the name of their form. */
const isLetterDrill = (drill: Drill) => drill.options.every((option) => !option.name);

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

/** Turns a lesson's lines into its exercises. */
export function buildSteps(lesson: Lesson, context: StepContext): Step[] {
  const { course, random, drawing } = context;
  const mix = <T>(list: readonly T[]) => shuffle(list, random);
  const canHear = (id: ItemId) => !context.listeningPaused && context.canHear(id);

  const items = lesson.itemIds.map(course.item);
  const words = items.filter((item): item is Word => item.kind === 'word');
  const phrases = items.filter((item): item is Phrase => item.kind === 'phrase');
  const drills = items.filter((item): item is Drill => item.kind === 'drill');

  // Wrong options come from the lesson's own topic before the rest of the course.
  const topic = course.levels.flatMap((level) => level.topics).find(({ id }) => id === lesson.topicId);
  const nearby: Item[] = (topic ? topic.lessons.flat() : lesson.itemIds).map(course.item);
  const nearWords = [...new Set([...nearby, ...course.items])].filter((item) => item.kind === 'word');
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
  /** A picture where there is one, with every third word asked in writing for variety. */
  const askWord = (word: Word, position: number): Step => {
    if (!drawing(word.id) || position % 3 === 2) return wordStep(word);
    const different = nearDrawn.filter((other) => drawing(other.id) !== drawing(word.id));
    const wrong = mix(others(word, different, 6)).slice(0, 3);
    return { type: 'picture', itemId: word.id, options: optionsWith(word, wrong) };
  };

  const withSpares = (tiles: string[], spares: string[], count: number) => {
    const used = new Set(tiles.map(normalise));
    return mix([...tiles, ...mix(spares.filter((spare) => !used.has(normalise(spare)))).slice(0, count)]);
  };
  const meaningStep = (phrase: Phrase): Step => {
    const tiles = wordsOf(phrase.en).map((word, i) =>
      i > 0 || /^I(['’]|$)/.test(word) ? word : word.toLowerCase(),
    );
    return {
      type: 'meaning',
      itemId: phrase.id,
      tiles: withSpares(tiles, SPARE_ENGLISH, tiles.length < 3 ? 3 : 2),
    };
  };
  /** One or two words are typed, since tiles would give them away. */
  const writeStep = (phrase: Phrase, heard: boolean): Step => {
    const tiles = wordsOf(plain(phrase.lt).toLowerCase());
    if (tiles.length < 3 || (heard && random() < 0.5)) return { type: 'typing', itemId: phrase.id, heard };
    const spares = phrase.decoys.length ? phrase.decoys.map((word) => word.toLowerCase()) : SPARE_LITHUANIAN;
    return {
      type: heard ? 'tapHear' : 'sentence',
      itemId: phrase.id,
      tiles: withSpares(tiles, spares, 2),
    };
  };
  const drillStep = (drill: Drill): Step =>
    isLetterDrill(drill) && canHear(drill.id)
      ? { type: 'letter', itemId: drill.id, options: letterOptions(drill, random) }
      : { type: 'ending', itemId: drill.id, options: mix(drill.options.map((option) => option.text)) };

  /** Two words that mean the same can't be told apart, so only the first one is used. */
  const pairs = (from: Word[]) => {
    const [first, ...rest] = from;
    return first ? [first, ...others(first, rest, MATCH_PAIRS - 1)].map((word) => word.id) : [];
  };

  if (lesson.kind !== 'new') {
    const all = [
      ...drills.map(drillStep),
      ...phrases.map((phrase, i) => writeStep(phrase, i % 2 === 1 && canHear(phrase.id))),
      ...words.map((word, i) => askWord(word, i + 1)),
    ];
    const isReview = lesson.kind === 'review';
    const steps = mix(all).slice(0, isReview ? REVIEW_STEPS : PRACTICE_STEPS);
    if (isReview && words.length > 3) steps.splice(4, 0, { type: 'match', itemIds: pairs(mix(words)) });
    return steps;
  }

  const steps: Step[] = [];
  const drillQueue = drills.map(drillStep);
  const rounds = Math.max(words.length, phrases.length, Math.ceil(drills.length / 2));
  for (let i = 0; i < rounds; i++) {
    const word = words[i];
    const phrase = phrases[i];
    if (word) steps.push(askWord(word, i));
    if (phrase) steps.push(meaningStep(phrase));
    steps.push(...drillQueue.splice(0, 1));
  }
  for (const phrase of phrases.slice(0, Math.max(2, 6 - drills.length))) steps.push(writeStep(phrase, false));
  const met = pairs([...new Set([...words, ...nearWords.filter((word) => context.isKnown(word.id))])]);
  if (words.length && met.length > 2) steps.push({ type: 'match', itemIds: met });
  steps.push(...drillQueue);
  const heard = phrases.find((phrase) => canHear(phrase.id));
  if (heard) steps.push(writeStep(heard, true));
  return steps;
}

/** The same exercise for someone who can't listen now. */
export function withoutListening(step: Step): Step {
  if (step.type === 'letter') return { ...step, type: 'ending' };
  if (step.type === 'tapHear') return { ...step, type: 'sentence' };
  if (step.type === 'typing') return { ...step, heard: false };
  return step;
}
