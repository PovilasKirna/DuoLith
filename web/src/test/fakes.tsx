import { type RenderOptions, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi } from 'vitest';
import type { Course, Judge, ProgressStore, Services, Sound } from '@/app/services';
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
  stop: vi.fn(),
});

export const blankProgress: Progress = {
  version: 1,
  lessonsDone: {},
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
  isOpen: () => true,
  dueItems: [],
  weakItems: [],
  recordAnswer: vi.fn(),
  recordPlacementAnswer: vi.fn(),
  finishLesson: vi.fn(() => ({ xp: 10, firstToday: true, perfect: true, streak: 1 })),
  leaveEarly: vi.fn(),
  begin: vi.fn(),
  setDailyGoal: vi.fn(),
  setSoundEffects: vi.fn(),
  setHaptics: vi.fn(),
  pauseListening: vi.fn(),
});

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
    ...services,
  };
  return { services: all, ...render(<ServicesProvider services={all}>{ui}</ServicesProvider>, options) };
}
