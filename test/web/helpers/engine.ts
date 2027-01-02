import type { CourseLoader, GivenAnswer } from '@/app/services';
import data from '@/content/course.json';
import { createCourse } from '@/engine/course';
import type { Random } from '@/engine/random';
import type { StepContext } from '@/engine/steps';
import { findTopic } from '@/layout/coursePath';
import type {
  CourseData,
  Drill,
  ItemId,
  Lesson,
  Pair,
  Phrase,
  Play,
  SaidNumber,
  Table,
  Talk,
  Word,
} from '@/types';

/** What a drill trains comes from the rules in C#, and the file doesn't have it. These are the ones that tests ask about. */
const trains: Record<ItemId, Pick<Drill, 'form' | 'use'>> = {
  'd-cukraus': { form: 'genitive', use: 'be' },
  'c-citrinos': { form: 'genitive', use: 'be' },
  '2d-neturiu-brolio': { form: 'genitive', use: 'ne' },
  'd-pienu': { form: 'instrumental', use: 'su' },
  'b-tu': { form: 'past', use: '2sg' },
};
/** Nobody has checked the syllables of the words in the course yet, so the tests bring their own. */
const said: Record<ItemId, Word['syllables']> = {
  'w-kate': { parts: ['ka', 'tė'], louder: 1 },
  '2w-sasiuvinis': { parts: ['są', 'siu', 'vi', 'nis'], louder: 0 },
};
const { levels, items } = data as unknown as CourseData;
export const course = createCourse({
  levels,
  items: items.map((item) => {
    if (item.kind === 'drill')
      return { ...item, ...(trains[item.id] ?? { form: null, use: null }), syllables: null };
    return item.kind === 'word' ? { ...item, syllables: said[item.id] ?? null } : item;
  }),
});
export const allLessons = course.levels.flatMap((level) => level.topics).flatMap((topic) => topic.lessons);

/** Each lesson of a step, and the hard one. Three when the course doesn't say how many. */
export function playsOf({ kind, parts = 3 }: Lesson): Play[] {
  if (kind === 'review') return [{ part: 1, parts: 1, isHard: true }];
  const usual = Array.from({ length: parts }, (_, i) => ({ part: i + 1, parts, isHard: false }));
  return [...usual, { part: parts, parts, isHard: true }];
}

/** What the API sends, made from the course in the file. */
export const load: CourseLoader = {
  async lesson(id) {
    const lesson = course.lesson(id);
    if (!lesson) return null;
    const others = course.items.filter((item) => item.kind === 'word' && !lesson.itemIds.includes(item.id));
    return { lesson, items: lesson.itemIds.map(course.item), wrongOptions: others.slice(0, 14) };
  },
  async topic(id) {
    const topic = findTopic(course, id)?.topic;
    if (!topic) return null;
    const taught = topic.lessons.filter(({ kind }) => kind === 'new');
    const ids = new Set(taught.flatMap((lesson) => lesson.itemIds));
    return { topic, items: [...ids].map(course.item) };
  },
  // The forms come from the rules in C#, so a test that needs them brings its own.
  async word(id) {
    return course.items.some((item) => item.id === id && item.kind === 'word')
      ? { forms: [], uses: [] }
      : null;
  },
};

/** The same numbers every time (mulberry32). */
export function seeded(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Everything can be heard, nothing has been learnt, and every other word has a drawing. */
export const contextWith = (changes: Partial<StepContext> = {}): StepContext => ({
  course,
  canHear: () => true,
  listeningPaused: false,
  strengthOf: () => null,
  isKnown: () => false,
  dueItems: [],
  drawing: (id) => (course.items.findIndex((item) => item.id === id) % 2 ? id : undefined),
  random: seeded(1),
  ...changes,
});

export const wordItem = (id: string, lt: string, en: string): Word => ({
  kind: 'word',
  id,
  lt,
  en,
  syllables: null,
});
export const phraseItem = (lt: string, en: string, alternatives: string[] = []): Phrase => ({
  kind: 'phrase',
  id: 'phrase',
  lt,
  en,
  alternatives,
  decoys: [],
});
export const drillItem = (lt: string, options: Drill['options'], tip = 'Tip.'): Drill => ({
  kind: 'drill',
  id: 'drill',
  lt,
  en: '',
  options,
  tip,
  form: null,
  use: null,
  syllables: null,
});

/** Nobody has written a table, a pair or a number yet, so the tests bring their own. */
/** A drill whose word is said in these parts. */
export const withSyllables = (id: ItemId, lt: string, parts: string[], louder: number): Drill => ({
  ...drillItem(lt, []),
  id,
  syllables: { parts, louder },
});

export const gerti: Table = {
  kind: 'table',
  id: '4t-gerti-prs',
  lt: 'gerti',
  en: 'to drink',
  form: 'present',
  forms: ['geriu', 'geri', 'geria', 'geriame', 'geriate'],
  decoys: ['gerk', 'gėrė'],
};

export const suniMatoKate: Pair = {
  kind: 'pair',
  id: '4r-suni-mato-kate',
  lt: 'Šunį mato katė.',
  en: 'The cat sees the dog.',
  swapped: 'The dog sees the cat.',
  question: 'Who sees whom?',
  who: 'w-kate',
  whom: 'w-suo',
  tip: 'The accusative, šunį, says whom. The order of the words doesn’t change that.',
  form: 'accusative',
};

export const puseKeturiu: SaidNumber = {
  kind: 'number',
  id: '4n-puse-keturiu',
  lt: 'Pusė keturių.',
  en: 'Half past three.',
  shows: '3:30',
  decoys: ['4:30', '4:00', '3:00'],
  question: 'What time is it?',
  tip: 'It says that half of the fourth hour has gone.',
};

export const atTheCafe: Talk = {
  kind: 'talk',
  id: '3s-kavineje',
  lt: 'Ko norėtumėte? Norėčiau arbatos. Su pienu ar be pieno? Be pieno, prašau.',
  en: 'At the café',
  people: [
    { name: 'The waiter', voice: 'zilvinas' },
    { name: 'Ona', voice: 'rima' },
  ],
  turns: [
    { who: 'The waiter', lt: 'Ko norėtumėte?', en: 'What would you like?' },
    { who: 'Ona', lt: 'Norėčiau arbatos.', en: 'I’d like some tea.' },
    { who: 'The waiter', lt: 'Su pienu ar be pieno?', en: 'With milk or without milk?' },
    { who: 'Ona', lt: 'Be pieno, prašau.', en: 'Without milk, please.' },
  ],
  questions: [
    {
      question: 'What does Ona want?',
      answer: 'Tea without milk',
      wrong: ['Tea with milk', 'Coffee without milk'],
      replyTo: null,
    },
    {
      question: 'What does Ona say?',
      answer: 'Be pieno, prašau.',
      wrong: ['Štai jūsų sąskaita.', 'Ko norėtumėte?'],
      replyTo: 3,
    },
  ],
};

export const answered = (itemId: ItemId, ok: boolean, repeat = false): GivenAnswer & { repeat: boolean } => ({
  itemId,
  ok,
  repeat,
  attempt: { exercise: 'typing', given: ok ? 'right' : 'wrong' },
});
