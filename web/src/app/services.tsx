import { createContext, type ReactNode, useContext } from 'react';
import type {
  Attempt,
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
  topic: Topic;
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

export type GivenAnswer = { itemId: ItemId; ok: boolean; attempt: Attempt };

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
  recordAnswer(answer: GivenAnswer & { repeat?: boolean }, kind: LessonKind): void;
  /** For seeing what people try. It costs no heart and isn’t practice. */
  recordPlacementAnswer(answer: GivenAnswer): void;
  finishLesson(result: LessonResult): LessonReward;
  /** Left before the end of a lesson or of the placement test. What was answered so far counts. */
  leaveEarly(): void;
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

export type Account = {
  /** Null when the server doesn't know this browser. */
  learner: string | null;
  /** Empty for a guest. */
  waysToSignIn: { way: string; address: string | null }[];
  /** The ways that work here. */
  offered: string[];
};

export type LeaveOptions = {
  /** Whose account was on the screen. */
  learner: string;
  /** Also deletes the account. */
  isDeleting?: boolean;
  /** Signs out even if that loses something that couldn't be sent. */
  isForced?: boolean;
};

/** Only after "done" is the browser empty. With "gone", that account wasn't signed in here any more. */
export type LeaveResult = 'done' | 'gone' | 'unsent' | 'sign-in-again' | 'failed';

export type SignInProblem = 'cancelled' | 'failed';

export type CodeAnswer = {
  /** With "no-account", the code still works. With "ended", only a new one helps. */
  result: 'signed-in' | 'no-account' | 'wrong' | 'ended';
  /** After a wrong code. */
  triesLeft?: number | null;
};

/** The page can't close now, because the last answers are nowhere else. */
export class UnsavedAnswers extends Error {}

export interface AccountService {
  /** Why the learner came back from Google without having signed in. */
  problem: SignInProblem | null;
  /** Throws without a connection. */
  read(): Promise<Account>;
  /** Leaves the app, and comes back to this page. Throws without a connection, or `UnsavedAnswers`. */
  signIn(returnTo: string): Promise<void>;
  /** Emails six digits. `wait` is in seconds, when it's too soon. Throws without a connection. */
  sendCode(email: string): Promise<'sent' | 'no-address' | 'not-sent' | { wait: number }>;
  /**
   * Signs in with the digits. Someone whose address has no account yet has to say that they want one. Throws without a
   * connection, or `UnsavedAnswers`.
   */
  checkCode(sent: { email: string; code: string; mayCreate: boolean }): Promise<CodeAnswer>;
  /** Loads the app again on this page, with whoever is signed in now. */
  open(page: string): void;
  leave(options: LeaveOptions): Promise<LeaveResult>;
  /** Whether someone has to say if a guest's progress goes to the account that they signed in to. */
  isAsked(): boolean;
  /** Calls back when that can have changed, also in another tab. */
  subscribe(listener: () => void): () => void;
  /** Throws when the browser has no space left to note it. */
  answer(add: boolean): Promise<void>;
}

export type Services = {
  course: Course;
  sound: Sound;
  progress: ProgressStore;
  judge: Judge;
  /** Null when this browser can't keep its progress on the server. */
  account: AccountService | null;
};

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
export const useAccountService = () => useServices().account;
