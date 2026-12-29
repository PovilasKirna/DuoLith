import { type RenderOptions, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi } from 'vitest';
import type { Course, Judge, ProgressStore, Services, Sound } from '@/app/services';
import { ServicesProvider } from '@/app/services';
import data from '@/content/course.json';
import type { CourseData, Item, Lesson, Progress } from '@/types';

/* Stand-ins for component tests. The real course content, with sound, progress and marking faked. */
const content = data as CourseData;

export function fakeCourse(): Course {
  const items = new Map(content.items.map((item) => [item.id, item]));
  const lessons = new Map<string, Lesson>();
  for (const level of content.levels)
    for (const topic of level.topics) {
      const shared = { topicId: topic.id, level: level.number };
      topic.lessons.forEach((itemIds, i) => {
        const id = `${topic.id}-${i + 1}`;
        lessons.set(id, { id, name: `Lesson ${i + 1}`, kind: 'new', itemIds, ...shared });
      });
      const id = `${topic.id}-r`;
      lessons.set(id, {
        id,
        name: 'Review',
        kind: 'review',
        itemIds: [...new Set(topic.lessons.flat())],
        ...shared,
      });
    }
  return {
    ...content,
    item: (id) => {
      const item = items.get(id);
      if (!item) throw new Error(`No item ${id}`);
      return item;
    },
    lesson: (id) => lessons.get(id),
    addItems: vi.fn(),
    lessonsOf: (topic) => [...lessons.values()].filter((lesson) => lesson.topicId === topic.id),
  };
}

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
  finishLesson: vi.fn(() => ({ xp: 10, firstToday: true, perfect: true, streak: 1 })),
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
    ...services,
  };
  return { services: all, ...render(<ServicesProvider services={all}>{ui}</ServicesProvider>, options) };
}
