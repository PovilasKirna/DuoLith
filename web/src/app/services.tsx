import { createContext, type ReactNode, useContext } from 'react';
import type {
  Attempt,
  CourseData,
  DrillForm,
  Item,
  ItemId,
  LearningReason,
  Lesson,
  LessonKind,
  Play,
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
/** A word in every case. */
export type CaseForms = {
  nominative: string;
  genitive: string;
  dative: string;
  accusative: string;
  instrumental: string;
  locative: string;
  vocative: string;
};
export type WordForms = {
  gender: 'masculine' | 'feminine';
  /** Null for a word that's taught in the plural, such as Kalėdos. */
  one: CaseForms | null;
  /** Null for a name, such as Lietuva. */
  many: CaseForms | null;
};
/** What the page of a word shows besides the word. */
export type WordNotes = {
  /** One for a noun, and one for each gender of an adjective, its own first. */
  forms: WordForms[];
  /** The sentences and drills that say it, with the form as the line says it, in small letters. */
  uses: { itemId: ItemId; form: string }[];
};
/** A wrong answer. For a picture or a meaning, `given` is the id of the word that they picked. */
export type Mistake = { itemId: ItemId; exercise: string; given: string; at: string };

/** Gets parts of the course when a page needs them. Null when there is no such lesson, topic or word. */
export type CourseLoader = {
  lesson(id: string): Promise<LessonContent | null>;
  topic(id: string): Promise<TopicNotes | null>;
  word(id: ItemId): Promise<WordNotes | null>;
};

export type SoundEffect = 'tap' | 'right' | 'wrong' | 'win';

type LineOptions = {
  slow?: boolean;
  /** Called with the place of each line that starts. */
  onLine?: (at: number) => void;
};
/** `refused`: the device wouldn't play them. `missing`: one of them isn't there, or can't be played on any device. */
export type LinesPlayed = 'played' | 'refused' | 'missing';

export interface Sound {
  canHear(id: ItemId): boolean;
  /** Plays a line. Resolves false when the device refused to play it. A new call stops the one before. */
  say(id: ItemId, options?: { slow?: boolean }): Promise<boolean>;
  /** A clip that says more than its line, such as "Čia yra kava" for "kava". */
  saysMore(id: ItemId): { says: string; meaning: string } | null;
  /** A short sound. Phones that can also vibrate. */
  effect(name: SoundEffect): void;
  preload(ids: ItemId[]): void;
  /** The recording of each line of a talk, by the one who says it. Null for a line that has none in that voice. */
  linesOf(talk: ItemId): (string | null)[];
  /** Plays recordings after each other, with a short pause between them. Resolves when they've ended or something stopped them. */
  playLines(hashes: string[], options?: LineOptions): Promise<LinesPlayed>;
  /** Plays a recording by its hash, also one that no line uses. Resolves like `say`. */
  playFile(hash: string): Promise<boolean>;
  preloadFiles(hashes: string[]): void;
  stop(): void;
}

export type LessonResult = {
  lessonId: string;
  kind: LessonKind;
  /** First answers only, in order. Repeats of a missed line don't count again. */
  answers: { itemId: ItemId; ok: boolean }[];
  mistakes: number;
  seconds: number;
  /** Null for practice. */
  play: Play | null;
};
export type LessonReward = {
  xp: number;
  firstToday: boolean;
  perfect: boolean;
  streak: number;
  /** The step wasn't gold before this lesson. */
  turnedGold: boolean;
  /** This lesson finished the step for the first time. */
  finishedStep: boolean;
};

/** How far someone is in a step. */
export type StepProgress = { partsDone: number; parts: number; isDone: boolean; isGold: boolean };

export type GivenAnswer = { itemId: ItemId; ok: boolean; attempt: Attempt };

export interface ProgressStore {
  progress: Progress;
  streak: number;
  xpToday: number;
  /** Also when a later step of its section is done. */
  isDone(lessonId: string): boolean;
  stepProgress(lesson: Lesson): StepProgress;
  /** Open when it is done, first in its topic, or follows a done lesson. */
  isOpen(lesson: Lesson, topic: Topic): boolean;
  dueItems: ItemId[];
  weakItems: ItemId[];
  /**
   * A missed `repeat` costs a heart like any other, but repeats don't change how well the item is known. Returns the id
   * that the answer has on the server, or null when it isn't sent there.
   */
  recordAnswer(
    answer: GivenAnswer & { repeat?: boolean; lessonId?: string },
    kind: LessonKind,
  ): string | null;
  /** For seeing what people try. It costs no heart and isn’t practice. */
  recordPlacementAnswer(answer: GivenAnswer): void;
  /** "I know this": it stays out of practice until they miss it, or take it back. */
  setKnown(itemId: ItemId, isKnown: boolean): void;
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
  /** Changing the account needs a sign-in from the last ten minutes. */
  hasJustSignedIn: boolean;
  /** Whether to offer a passkey now. Once for each account, and not when it has one. */
  isOfferDue: boolean;
  /** Whether Google or an emailed code isn't enough for this account. */
  hasTwoSteps: boolean;
  /** Whether someone has just done the first step here. Until the second, the browser belongs to whoever was here before. */
  needsSecondStep: boolean;
  /** Whether they may use the admin panel. */
  hasRole: boolean;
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
/** With 'last-admin', nobody else could give a role to anyone. */
export type LeaveResult = 'done' | 'gone' | 'unsent' | 'sign-in-again' | 'last-admin' | 'failed';

/** With 'last-key', they have a role in the admin panel, and couldn't get in any more. */
export type KeyStays = 'too-long-ago' | 'signed-out' | 'last-key';

/** The ones after "failed" are for someone who is signed in and wanted to add Google. */
export type SignInProblem = 'cancelled' | 'failed' | 'not-added' | 'taken' | 'has-another' | 'too-long-ago';

export type CodeAnswer = {
  /**
   * With "second-step", the account wants a code from an app too. With "no-account", the code still works. With "ended",
   * only a new one helps.
   */
  result: 'signed-in' | 'second-step' | 'no-account' | 'wrong' | 'ended';
  /** After a wrong code. */
  triesLeft?: number | null;
};

export type AddAnswer = {
  /** With "wrong", the code still works, and with "too-long-ago" too. */
  result: 'added' | 'taken' | 'has-another' | 'wrong' | 'ended' | 'too-long-ago' | 'signed-out';
  /** After a wrong code. */
  triesLeft?: number | null;
};

export type Passkey = {
  id: string;
  /** The browser that made it. */
  name: string;
  createdAt: string;
};

/** With "cancelled", someone closed the window, or has no passkey here: browsers don't say which. */
export type PasskeySignIn = 'signed-in' | 'cancelled' | 'refused' | 'ended';

/** With "already-there", this device has one for this account. */
export type AddPasskeyAnswer =
  'added' | 'cancelled' | 'already-there' | 'refused' | 'too-many' | 'ended' | 'too-long-ago' | 'signed-out';

/** With "wrong", they can try again. After "locked", only a passkey helps for an hour. */
export type SecondStepAnswer = 'signed-in' | 'wrong' | 'locked' | 'ended';

/** What an app needs, as text to type and for a QR code. */
export type NewAuthenticator = { secret: string; uri: string } | 'too-long-ago' | 'signed-out';

/** Nobody can see the recovery codes again. */
export type SwitchedOn = { recoveryCodes: string[] } | 'wrong' | 'replaced' | 'too-long-ago' | 'signed-out';

/** The page can't close now, because the last answers are nowhere else. */
export class UnsavedAnswers extends Error {}

/** Which reminders someone wants. */
export type EmailChoices = { streakReminder: boolean; weeklySummary: boolean; beenAway: boolean };

/** Without an address, nothing can be sent. */
export type ReminderEmails = { address: string | null; choices: EmailChoices };

export interface AccountService {
  /** Why the learner came back from Google without having signed in. */
  problem: SignInProblem | null;
  /** Throws without a connection. */
  read(): Promise<Account>;
  /**
   * Leaves the app, and comes back to this page. With `addTo`, that learner's account gets Google as another way to sign
   * in. Throws without a connection, or `UnsavedAnswers`.
   */
  signIn(returnTo: string, addTo?: string): Promise<void>;
  /** Emails six digits. `wait` is in seconds, when it's too soon. Throws without a connection. */
  sendCode(email: string): Promise<'sent' | 'no-address' | 'not-sent' | { wait: number }>;
  /**
   * Signs in with the digits. Someone whose address has no account yet has to say that they want one. Throws without a
   * connection, or `UnsavedAnswers`.
   */
  checkCode(sent: { email: string; code: string; mayCreate: boolean }): Promise<CodeAnswer>;
  /** Lets the address that got the code sign in to this learner's account too. Throws without a connection. */
  addEmail(sent: { email: string; code: string; learner: string }): Promise<AddAnswer>;
  /** Whether this browser has what passkeys need. */
  canUsePasskeys(): boolean;
  /** The newest first. Throws without a connection. */
  passkeys(): Promise<Passkey[]>;
  /** Opens the browser's own window. Throws without a connection, or `UnsavedAnswers`. */
  signInWithPasskey(): Promise<PasskeySignIn>;
  /** Opens the browser's own window, to make a passkey for this learner's account. Throws without a connection. */
  addPasskey(learner: string): Promise<AddPasskeyAnswer>;
  /** Nobody asks this learner again. Throws without a connection. */
  answerOffer(learner: string): Promise<void>;
  /** Signs out every other browser too. Throws without a connection. */
  removePasskey(learner: string, id: string): Promise<'removed' | KeyStays>;
  /** With six digits from the app, or a recovery code. Throws without a connection, or `UnsavedAnswers`. */
  finishSignIn(code: string): Promise<SecondStepAnswer>;
  /** Nothing changes until `switchOnTwoSteps`. Throws without a connection. */
  startTwoSteps(learner: string): Promise<NewAuthenticator>;
  /** Signs out every other browser too. Throws without a connection. */
  switchOnTwoSteps(learner: string, secret: string, code: string): Promise<SwitchedOn>;
  /** Signs out every other browser too. Throws without a connection. */
  switchOffTwoSteps(learner: string): Promise<'off' | KeyStays>;
  /** Throws without a connection. */
  readEmails(learner: string): Promise<ReminderEmails | 'signed-out'>;
  /**
   * Only what changed, so that an old page can't bring back what was switched off somewhere else. Returns how things are
   * then. The emails go by the time where this browser is. Throws without a connection.
   */
  saveEmails(learner: string, changed: Partial<EmailChoices>): Promise<ReminderEmails | 'signed-out'>;
  /** Says where this browser is now, every few minutes at most. Nobody has to wait for it or know that it failed. */
  tellTimeZone(learner: string): Promise<void>;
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

/** Someone says that a line has a mistake. */
export type Report = {
  /** The same when it's sent again, so that it counts once. */
  id: string;
  itemId: ItemId;
  exercise: string;
  problem: 'Answer' | 'Sound' | 'Lithuanian' | 'English';
  /** From `recordAnswer`. */
  answerId: string | null;
};

export type MistakesAbout = { wordId: ItemId } | { form: DrillForm };

export type Services = {
  course: Course;
  sound: Sound;
  progress: ProgressStore;
  judge: Judge;
  /** Null when this browser can't keep its progress on the server. */
  account: AccountService | null;
  /** With the key and the kind from the link in an email. Throws without a connection. */
  switchEmailOff(key: string, kind: string): Promise<void>;
  /** False when there were too many from this address in the last hour. Throws without a connection. */
  sendReport(report: Report): Promise<boolean>;
  /** Where they missed a word, or a case or a time, last. Throws without a connection. */
  findMistakes(about: MistakesAbout): Promise<Mistake[]>;
};

const ServicesContext = createContext<Partial<Services> | null>(null);

export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
  return <ServicesContext value={services}>{children}</ServicesContext>;
}

/** For the pages that are finished before anyone opens them. They have a few lines and a voice, and no learner. */
export function LinesProvider({
  children,
  ...lines
}: Pick<Services, 'course' | 'sound'> & { children: ReactNode }) {
  return <ServicesContext value={lines}>{children}</ServicesContext>;
}

function useService<Name extends keyof Services>(name: Name): Services[Name] {
  const service: Services[Name] | undefined = useContext(ServicesContext)?.[name];
  if (service === undefined) throw new Error(`No ${name} here. Wrap this in ServicesProvider`);
  return service;
}
export const useCourse = () => useService('course');
export const useSound = () => useService('sound');
export const useProgress = () => useService('progress');
export const useJudge = () => useService('judge');
export const useAccountService = () => useService('account');
export const useFindMistakes = () => useService('findMistakes');
export const useSendReport = () => useService('sendReport');
export const useSwitchEmailOff = () => useService('switchEmailOff');
