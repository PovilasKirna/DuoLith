import { type RenderOptions, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi } from 'vitest';
import { AccountProvider } from '@/account/AccountProvider';
import type {
  Account,
  AccountService,
  Course,
  Judge,
  LeaveResult,
  ProgressStore,
  ReminderEmails,
  Services,
  Sound,
} from '@/app/services';
import { ServicesProvider } from '@/app/services';
import data from '@/content/course.json';
import { createCourse } from '@/engine/course';
import type { CourseData, Item, Progress } from '@/types';

/* Stand-ins for component tests. The real course content, with sound, progress and marking faked. */
export const fakeCourse = (): Course => createCourse(data as CourseData);

export const fakeSound = (): Sound => ({
  canHear: () => true,
  say: vi.fn(async () => true),
  saysMore: () => null,
  effect: vi.fn(),
  preload: vi.fn(),
  playFile: vi.fn(async () => true),
  linesOf: () => [],
  playLines: vi.fn(async () => 'played' as const),
  preloadFiles: vi.fn(),
  stop: vi.fn(),
});

export const blankProgress: Progress = {
  version: 1,
  lessonsDone: {},
  partsDone: {},
  goldAt: {},
  xpByDay: {},
  dailyGoal: 20,
  hearts: 5,
  nextHeartAt: null,
  items: {},
  soundEffects: true,
  haptics: true,
  noListeningUntil: null,
  start: null,
  updatedAt: 0,
  revision: 0,
  learner: null,
};

export const fakeProgress = (progress: Partial<Progress> = {}): ProgressStore => ({
  progress: { ...blankProgress, ...progress },
  streak: 0,
  xpToday: 0,
  isDone: (id) => !!progress.lessonsDone?.[id],
  stepProgress: ({ id, parts = 1 }) => ({
    partsDone: progress.partsDone?.[id] ?? 0,
    parts,
    isDone: !!progress.lessonsDone?.[id],
    isGold: !!progress.goldAt?.[id],
  }),
  isOpen: () => true,
  dueItems: [],
  weakItems: [],
  recordAnswer: vi.fn(() => null),
  recordPlacementAnswer: vi.fn(),
  setKnown: vi.fn(),
  finishLesson: vi.fn(() => ({
    xp: 10,
    firstToday: true,
    perfect: true,
    streak: 1,
    turnedGold: false,
    finishedStep: false,
  })),
  leaveEarly: vi.fn(),
  begin: vi.fn(),
  setDailyGoal: vi.fn(),
  setSoundEffects: vi.fn(),
  setHaptics: vi.fn(),
  pauseListening: vi.fn(),
});

/** Null is an account that can't be read. */
export function fakeAccount(account: Account | null, options: Partial<AccountService> = {}) {
  let isAsked = false;
  let emails: ReminderEmails = {
    address: 'ona@example.com',
    choices: { streakReminder: false, weeklySummary: false, beenAway: false },
  };
  const listeners = new Set<() => void>();
  const ask = (is: boolean) => {
    isAsked = is;
    for (const listener of listeners) listener();
  };
  const service: AccountService = {
    problem: null,
    read: vi.fn(async () => {
      if (!account) throw new Error('No connection');
      return account;
    }),
    signIn: vi.fn(async () => {}),
    sendCode: vi.fn(async () => 'sent' as const),
    checkCode: vi.fn(async () => ({ result: 'signed-in' as const })),
    addEmail: vi.fn(async () => ({ result: 'added' as const })),
    canUsePasskeys: () => true,
    passkeys: vi.fn(async () => []),
    signInWithPasskey: vi.fn(async () => 'signed-in' as const),
    addPasskey: vi.fn(async () => 'added' as const),
    answerOffer: vi.fn(async () => {}),
    removePasskey: vi.fn(async () => 'removed' as const),
    finishSignIn: vi.fn(async () => 'signed-in' as const),
    startTwoSteps: vi.fn(async () => ({
      secret: 'JBSWY3DPEHPK3PXP',
      uri: 'otpauth://totp/Gandrius?secret=JBSWY3DPEHPK3PXP&issuer=Gandrius',
    })),
    switchOnTwoSteps: vi.fn(async () => ({ recoveryCodes: ['2FBQC-9XKDP', 'R7H2M-4WJTN'] })),
    switchOffTwoSteps: vi.fn(async () => 'off' as const),
    readEmails: vi.fn(async () => emails),
    saveEmails: vi.fn(async (_, changed) => {
      emails = { ...emails, choices: { ...emails.choices, ...changed } };
      return emails;
    }),
    tellTimeZone: vi.fn(async () => {}),
    open: vi.fn(),
    leave: vi.fn(async (): Promise<LeaveResult> => 'done'),
    isAsked: () => isAsked,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    answer: vi.fn(async () => ask(false)),
    ...options,
  };
  return { service, ask };
}

const same = (a: string, b: string) => {
  const words = (s: string) =>
    s
      .toLowerCase()
      .replace(/[[\].,!?]/g, '')
      .trim();
  return words(a) === words(b);
};
export const fakeJudge: Judge = {
  lithuanian: (text, item: Item) => ({ ok: same(text, item.lt), showAnswer: true }),
  english: (text, item: Item) => ({ ok: same(text, item.en) }),
};

export function renderWith(ui: ReactElement, services: Partial<Services> = {}, options?: RenderOptions) {
  const all = {
    course: fakeCourse(),
    sound: fakeSound(),
    progress: fakeProgress(),
    judge: fakeJudge,
    account: null,
    switchEmailOff: vi.fn(async () => {}),
    sendReport: vi.fn(async () => true),
    findMistakes: vi.fn(async () => []),
    ...services,
  };
  const wrapped = (
    <ServicesProvider services={all}>
      <AccountProvider>{ui}</AccountProvider>
    </ServicesProvider>
  );
  return { services: all, ...render(wrapped, options) };
}
