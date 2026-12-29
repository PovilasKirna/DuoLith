import { useSyncExternalStore } from 'react';
import type { Course, LessonResult, LessonReward, ProgressStore } from '@/app/services';
import type { ItemId, LearningReason, LessonKind, Progress } from '@/types';
import {
  answer,
  blankProgress,
  catchUp,
  dayOf,
  dueItems,
  finishLesson,
  isDone,
  isOpen,
  LISTENING_PAUSE,
  streakAt,
  weakItems,
  xpOn,
} from './progress';
import { readFirstVersion, readSaved } from './progress-saved';

export const PROGRESS_KEY = 'gandrius-progress';
export const FIRST_VERSION_KEY = 'lt-course-1';
const LOOK_EVERY = 30_000;

/** Lives outside React. Give `getSnapshot` and `subscribe` to `useSyncExternalStore`, or call `useProgressStore`. */
export type ProgressSource = {
  getSnapshot(): ProgressStore;
  subscribe(listener: () => void): () => void;
};

type Options = { course: Course; storage?: Storage | null; clock?: () => number };

/** Reading `localStorage` itself throws when the browser blocks site data. */
function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function read(storage: Storage | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function createProgressStore({
  course,
  storage = browserStorage(),
  clock = Date.now,
}: Options): ProgressSource {
  const listeners = new Set<() => void>();
  const rewards = new WeakMap<LessonResult, LessonReward>();

  const actions = {
    recordAnswer(itemId: ItemId, ok: boolean, kind: LessonKind, repeat = false) {
      change((current, now) => answer(current, { itemId, ok, kind, repeat }, now));
    },
    /** The same result gives the same reward, so a page that renders twice can't count a lesson twice. */
    finishLesson(result: LessonResult): LessonReward {
      if (!rewards.has(result))
        change((current, now) => {
          const finished = finishLesson(current, result, course, now);
          rewards.set(result, finished.reward);
          return finished.progress;
        });
      return rewards.get(result) as LessonReward;
    },
    begin: ({ reason, level, dailyGoal }: { reason: LearningReason; level: number; dailyGoal: number }) =>
      change((current) => ({ ...current, dailyGoal, start: { reason, level } })),
    setDailyGoal: (dailyGoal: number) => change((current) => ({ ...current, dailyGoal })),
    setSoundEffects: (soundEffects: boolean) => change((current) => ({ ...current, soundEffects })),
    setHaptics: (haptics: boolean) => change((current) => ({ ...current, haptics })),
    pauseListening: () => change((current, now) => ({ ...current, noListeningUntil: now + LISTENING_PAUSE })),
  };

  let lastText = read(storage, PROGRESS_KEY);
  let progress = catchUp(firstProgress(lastText), clock());
  let snapshot = view();
  if (lastText === null && progress.updatedAt) save();

  function firstProgress(text: string | null): Progress {
    const saved = text === null ? null : readSaved(text);
    if (saved) return saved;
    const old = read(storage, FIRST_VERSION_KEY);
    return (old === null ? null : readFirstVersion(old)) ?? blankProgress();
  }

  /** When storage is full or blocked, progress lasts until the page is closed. */
  function save() {
    const text = JSON.stringify(progress);
    try {
      storage?.setItem(PROGRESS_KEY, text);
      lastText = text;
    } catch {}
  }

  /** Takes over what another tab has saved since our last look, unless ours is newer and couldn't be saved. */
  function readOtherTabs() {
    const text = read(storage, PROGRESS_KEY);
    if (text === lastText) return;
    lastText = text;
    const saved = text === null ? null : readSaved(text);
    if (saved && saved.updatedAt >= progress.updatedAt) progress = saved;
  }

  function view(): ProgressStore {
    const now = clock();
    const current = progress;
    return {
      ...actions,
      progress,
      streak: streakAt(progress, now),
      xpToday: xpOn(progress, dayOf(now)),
      dueItems: dueItems(progress, course, now),
      weakItems: weakItems(progress, course),
      isDone: (lessonId) => isDone(current, lessonId),
      isOpen: (lesson, topic) => isOpen(current, lesson, topic, course),
    };
  }

  function publish() {
    snapshot = view();
    for (const listener of listeners) listener();
  }

  function change(update: (current: Progress, now: number) => Progress) {
    const now = clock();
    readOtherTabs();
    // Later than the last save even when the clock was set back, so that other tabs accept it.
    const updatedAt = Math.max(now, progress.updatedAt + 1);
    progress = { ...update(catchUp(progress, now), now), updatedAt };
    save();
    publish();
  }

  /** Time passes too: hearts grow back, items become due and a new day starts. */
  function look() {
    readOtherTabs();
    progress = catchUp(progress, clock());
    const next = view();
    const changed =
      next.progress !== snapshot.progress ||
      next.streak !== snapshot.streak ||
      next.xpToday !== snapshot.xpToday ||
      next.dueItems.length !== snapshot.dueItems.length;
    if (changed) publish();
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key === PROGRESS_KEY) look();
  };
  let timer: ReturnType<typeof setInterval> | undefined;

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      if (!listeners.size) {
        timer = setInterval(look, LOOK_EVERY);
        window.addEventListener('storage', onStorage);
        document.addEventListener('visibilitychange', look);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size) return;
        clearInterval(timer);
        window.removeEventListener('storage', onStorage);
        document.removeEventListener('visibilitychange', look);
      };
    },
  };
}

export const useProgressStore = (source: ProgressSource) =>
  useSyncExternalStore(source.subscribe, source.getSnapshot);
