/** Types shared by the engine, the exercises and the pages. */

export type ItemId = string;

type ItemBase = { id: ItemId; lt: string; en: string };
export type Word = ItemBase & {
  kind: 'word';
  /** Null until somebody has checked them. */
  syllables: Syllables | null;
};
/** How a word is said. `louder` is the place of the part that's said louder. */
export type Syllables = { parts: string[]; louder: number };
export type Phrase = ItemBase & { kind: 'phrase'; alternatives: string[]; decoys: string[] };
/** `lt` holds the answer in square brackets: "Kava be cukr[aus]." */
export type Drill = ItemBase & {
  kind: 'drill';
  options: DrillOption[];
  tip: string;
  /** The case or the time it trains. Null for a letter, and in a version from before drills had one. */
  form: DrillForm | null;
  /** Why that form is needed, such as "be", "tool" or "1sg". */
  use: string | null;
  /** Of the word with the answer, when only the louder part tells it from another form. */
  syllables: Syllables | null;
};
export type DrillForm =
  | 'nominative'
  | 'genitive'
  | 'dative'
  | 'accusative'
  | 'instrumental'
  | 'locative'
  | 'vocative'
  | 'present'
  | 'past'
  | 'future'
  | 'habit'
  | 'command'
  | 'would';
/** A verb in one time. `lt` is the verb as a dictionary has it, and `forms` are those of `PERSONS`. */
export type Table = ItemBase & {
  kind: 'table';
  form: DrillForm;
  forms: string[];
  /** Forms of the same verb that have no place in the table. */
  decoys: string[];
};
/** Who does something to whom. Only an ending says which. */
export type Pair = ItemBase & {
  kind: 'pair';
  /** The wrong answer, the other way round. */
  swapped: string;
  /** Such as "Who sees whom?" */
  question: string;
  /** Words with a picture. They can be from another lesson. */
  who: ItemId;
  whom: ItemId;
  tip: string;
  form: DrillForm;
};
/** Someone says a price, a time or just a number, and learners pick what it is. */
export type SaidNumber = ItemBase & {
  kind: 'number';
  /** In digits, such as "15 €", "3:30" or "15". */
  shows: string;
  /** Three others that are easy to mix up with it. */
  decoys: string[];
  /** Such as "How much is it?" */
  question: string;
  tip: string | null;
};
/** Two people say a few lines. `lt` is all of them in one, and `en` says where it is, such as "At the café". */
export type Talk = ItemBase & {
  kind: 'talk';
  people: { name: string; voice: string }[];
  /** `who` is the name of one of the people. */
  turns: { who: string; lt: string; en: string }[];
  questions: TalkQuestion[];
};
/** About the talk, in English. Or it asks for a missing line, in Lithuanian: the one after line `replyTo`, from 1. */
export type TalkQuestion = { question: string; answer: string; wrong: string[]; replyTo: number | null };
export type DrillOption = { text: string; name: string | null };
export type Item = Word | Phrase | Drill | Table | Pair | SaidNumber | Talk;

export type Topic = {
  id: string;
  name: string;
  translation: string;
  grammar: string;
  /** In order, ending with the review. */
  lessons: Lesson[];
};
export type Level = { number: number; name: string; topics: Topic[] };
export type CourseData = { items: Item[]; levels: Level[] };

/**
 * What a step on the path is for: `new` words, `variations` of them (Practice), a `reminder` of the section before, or
 * the test, which the code calls `review`. `practice` is the Practise page.
 */
export type LessonKind = 'new' | 'variations' | 'reminder' | 'review' | 'practice';
/** A step on the path, in the words of docs/learning.md. */
export type Lesson = {
  /** "raides-1", "raides-r" for the review, or "practice". Stable: progress is stored under it. */
  id: string;
  name: string;
  kind: LessonKind;
  /** How many lessons it takes to finish it. One when it isn't said, as in a copy from before. */
  parts?: number;
  itemIds: ItemId[];
  topicId: string | null;
  level: number | null;
};

/** Which lesson of a step this is. */
export type Play = {
  /** From 1. When the step is done already, it's the last one. */
  part: number;
  parts: number;
  /** The long one without help. Finished without a mistake, it turns the step to gold. A test always is. */
  isHard: boolean;
};

/** They read along while it plays, only hear it, or only read it because there's no sound now. */
export type TalkWay = 'along' | 'heard' | 'written';

/** One exercise in a lesson. */
export type Step =
  | { type: 'picture'; itemId: ItemId; options: ItemId[] }
  | { type: 'word'; itemId: ItemId; options: ItemId[] }
  /** A word, built from its syllables. */
  | { type: 'syllables'; itemId: ItemId; tiles: string[] }
  | { type: 'meaning'; itemId: ItemId; tiles: string[] }
  | { type: 'sentence'; itemId: ItemId; tiles: string[] }
  | { type: 'tapHear'; itemId: ItemId; tiles: string[] }
  | { type: 'typing'; itemId: ItemId; heard: boolean }
  | { type: 'letter'; itemId: ItemId; options: string[] }
  | { type: 'ending'; itemId: ItemId; options: string[] }
  /** `gaps` are the places of the forms that are missing, from the top. */
  | { type: 'table'; itemId: ItemId; gaps: number[]; tiles: string[] }
  /** `options` are what it says and the other way round, mixed. */
  | { type: 'pair'; itemId: ItemId; options: string[] }
  /** `heard`: they only hear it. Otherwise it's written, for someone who can't listen now. */
  | { type: 'number'; itemId: ItemId; options: string[]; heard: boolean }
  /** `question` is its place in the talk. */
  | { type: 'talk'; itemId: ItemId; question: number; options: string[]; way: TalkWay }
  /** The same, for a question that asks for a missing line. */
  | { type: 'reply'; itemId: ItemId; question: number; options: string[]; way: TalkWay }
  | { type: 'match'; itemIds: ItemId[] }
  /** Only in practice. They say themselves whether they knew the word. */
  | { type: 'card'; itemId: ItemId };
export type StepType = Step['type'];
export type StepOf<T extends StepType> = Extract<Step, { type: T }>;

export type Verdict = {
  ok: boolean;
  /** One sentence of help, such as the grammar rule. */
  note?: string;
  /** What the note ends with in Lithuanian. It's apart, so that a screen reader says it in Lithuanian. */
  noteLt?: string;
  /** Show the full answer even when it was right. */
  showAnswer?: boolean;
};

/** @property given The words they typed or built, the ending or letter they picked, or the id of the word they picked. */
export type Reply = { given: string; mark: () => Verdict };

/** How a line was asked and what the learner answered. Null for matching pairs. */
export type Attempt = { exercise: string; given: string | null };

/**
 * Every exercise component takes these props. It calls `onReady` with the current answer and how to mark it, or
 * null while there is no answer; the lesson player owns the Check button and the feedback bar. `verdict` is set once
 * the answer has been checked, and the exercise must then stop accepting input and show right and wrong.
 * An exercise that checks itself (match) calls `onFinish` instead.
 */
export type ExerciseProps<T extends StepType> = {
  step: StepOf<T>;
  verdict: Verdict | null;
  onReady: (reply: Reply | null) => void;
  onFinish: (verdict: Verdict) => void;
};

export type LearningReason = 'family' | 'living' | 'work' | 'travel' | 'curious';

/** What we know about one learner. Dates are local days, "2026-12-29". Times are milliseconds. */
export type Progress = {
  version: 1;
  lessonsDone: Record<string, number>;
  /** How many lessons of a step are finished, while it isn't done. */
  partsDone: Record<string, number>;
  /** When a step turned to gold. It stays. */
  goldAt: Record<string, number>;
  xpByDay: Record<string, number>;
  dailyGoal: number;
  hearts: number;
  nextHeartAt: number | null;
  /**
   * Strength 0 to 9, and when the item is due again. `knownAt` is when they said that they know it. It isn't there when
   * they didn't, or have missed it since.
   */
  items: Record<ItemId, { strength: number; dueAt: number; knownAt?: number }>;
  soundEffects: boolean;
  haptics: boolean;
  /** Listening exercises are skipped until this time. */
  noListeningUntil: number | null;
  /** The answers from the first visit, or null before it. `level` is where the path opens at first. */
  start: { reason: LearningReason; level: number } | null;
  updatedAt: number;
  /** Which version of the server's copy this contains. Zero before the server has one. */
  revision: number;
  /** Whose progress this is, once the server has said so. */
  learner: string | null;
};
