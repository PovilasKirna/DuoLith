import { createContext, type ReactNode, useContext } from 'react';
import type {
  CourseData,
  Item,
  ItemId,
  LearningReason,
  Lesson,
  LessonKind,
  Progress,
  Topic,
  Verdict,
} from '@/types';

/** The course, with lookups. */
export interface Course extends CourseData {
  item(id: ItemId): Item;
  lesson(id: string): Lesson | undefined;
  /** The lessons of a topic in order, ending with its review. */
  lessonsOf(topic: Topic): Lesson[];
  /** Lines that came from the API. They replace the ones with the same ids. */
  addItems(items: Item[]): void;
}

/** Everything a lesson needs, apart from its sound. */
export type LessonContent = {
  lesson: Lesson;
  items: Item[];
  /** Words from outside the lesson, to offer as wrong answers. */
  wrongOptions: Item[];
};
/** What the notes of a topic show. */
export type TopicNotes = {
  /** With its lessons in order, ending with the review. */
  topic: Omit<Topic, 'lessons'> & { lessons: Lesson[] };
  /** Every line of its lessons. */
  items: Item[];
};
/** Gets parts of the course when a page needs them. Null when there is no such lesson or topic. */
export type CourseLoader = {
  lesson(id: string): Promise<LessonContent | null>;
  topic(id: string): Promise<TopicNotes | null>;
};

export type SoundEffect = 'tap' | 'right' | 'wrong' | 'win';

export interface Sound {
  canHear(id: ItemId): boolean;
  /** Plays a line. Resolves false when the device refused to play it. A new call stops the one before. */
  say(id: ItemId, options?: { slow?: boolean }): Promise<boolean>;
  /** A clip that says more than its line, such as "Čia yra kava" for "kava". */
  saysMore(id: ItemId): { says: string; meaning: string } | null;
  /** A short sound. Phones that can also vibrate. */
  effect(name: SoundEffect): void;
  preload(ids: ItemId[]): void;
  stop(): void;
}

export type LessonResult = {
  lessonId: string;
  kind: LessonKind;
  /** First answers only, in order. Repeats of a missed line don't count again. */
  answers: { itemId: ItemId; ok: boolean }[];
  mistakes: number;
  seconds: number;
};
export type LessonReward = { xp: number; firstToday: boolean; perfect: boolean; streak: number };

export interface ProgressStore {
  progress: Progress;
  streak: number;
  xpToday: number;
  isDone(lessonId: string): boolean;
  /** Open when it is done, first in its topic, or follows a done lesson. */
  isOpen(lesson: Lesson, topic: Topic): boolean;
  dueItems: ItemId[];
  weakItems: ItemId[];
  /** A missed `repeat` costs a heart like any other, but repeats don't change how well the item is known. */
  recordAnswer(itemId: ItemId, ok: boolean, kind: LessonKind, repeat?: boolean): void;
  finishLesson(result: LessonResult): LessonReward;
  /** Keeps the answers from the first visit. */
  begin(answers: { reason: LearningReason; level: number; dailyGoal: number }): void;
  setDailyGoal(xp: number): void;
  setSoundEffects(on: boolean): void;
  setHaptics(on: boolean): void;
  pauseListening(): void;
}

/** Marks answers. Pure functions; exercises call them from the function they give to `onReady`. */
export interface Judge {
  /** Typed or built Lithuanian. `strict` refuses missing diacritics; `heard` accepts only the exact line. */
  lithuanian(text: string, item: Item, options?: { strict?: boolean; heard?: boolean }): Verdict;
  /** Built English. */
  english(text: string, item: Item): Verdict;
}

export type Services = { course: Course; sound: Sound; progress: ProgressStore; judge: Judge };

const ServicesContext = createContext<Services | null>(null);

export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
  return <ServicesContext value={services}>{children}</ServicesContext>;
}

function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('Wrap this in ServicesProvider');
  return services;
}
export const useCourse = () => useServices().course;
export const useSound = () => useServices().sound;
export const useProgress = () => useServices().progress;
export const useJudge = () => useServices().judge;
