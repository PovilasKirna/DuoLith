import { useSyncExternalStore } from 'react';
import type { Course, GivenAnswer, LessonResult, LessonReward, ProgressStore } from '@/app/services';
import type { ItemId, LearningReason, LessonKind, Progress } from '@/types';
import type { Outbox, ProgressEvent } from './outbox';
import {
  answer,
  blankProgress,
  catchUp,
  dayOf,
  doneSteps,
  dueItems,
  finishLesson,
  isOpen,
  LISTENING_PAUSE,
  setKnown,
  stepProgress,
  streakAt,
  weakItems,
  xpOn,
} from './progress';
import { readFirstVersion, readSaved } from './progress-saved';
import { isoTime, progressFrom, type Snapshot, settingsOf } from './progress-sent';

export const PROGRESS_KEY = 'gandrius-progress';
export const FIRST_VERSION_KEY = 'lt-course-1';
const LOOK_EVERY = 30_000;

/** Lives outside React. Give `getSnapshot` and `subscribe` to `useSyncExternalStore`, or call `useProgressStore`. */
export type ProgressSource = {
  getSnapshot(): ProgressStore;
  subscribe(listener: () => void): () => void;
  /** Looks at what other tabs have saved, and at the clock. */
  look(): void;
  /**
   * Replaces the progress with a newer copy from the server, unless something hasn't been sent yet. When it's someone
   * else's, that doesn't matter, because it isn't in there anyway.
   */
  takeOver(snapshot: Snapshot, isSomeoneElse?: boolean): void;
  /** Goes back to the server's copy after it refused something that is already in ours. */
  undoRefused(snapshot: Snapshot): void;
  /** For when the server has lost its copy: whatever it has next is newer. */
  forgetRevision(): void;
  /** Forgets everything, in all tabs. */
  startAgain(): void;
};

type Options = {
  course: Course;
  /** Its number, so that the server knows which text was answered. */
  courseVersion?: number;
  storage?: Storage | null;
  /** Gets everything that the server has to know. Without one, progress stays in the browser. */
  outbox?: Outbox | undefined;
  /** Called after a lesson, the questions of the first visit and the placement test, also when they were left early. */
  onStageEnd?: () => void;
  clock?: () => number;
};

/** An event without what all events have. */
type EventDetails = ProgressEvent extends infer Event
  ? Event extends ProgressEvent
    ? Omit<Event, 'id' | 'at'>
    : never
  : never;

/** Reading `localStorage` itself throws when the browser blocks site data. */
export function browserStorage(): Storage | null {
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
  courseVersion,
  storage = browserStorage(),
  outbox,
  onStageEnd,
  clock = Date.now,
}: Options): ProgressSource {
  const listeners = new Set<() => void>();
  const version = courseVersion && { courseVersion };
  const rewards = new WeakMap<LessonResult, LessonReward>();

  const actions = {
    recordAnswer(
      {
        itemId,
        ok,
        repeat = false,
        attempt,
        lessonId,
      }: GivenAnswer & { repeat?: boolean; lessonId?: string },
      kind: LessonKind,
    ) {
      return change(
        (current, now) => answer(current, { itemId, ok, kind, repeat }, now),
        () => ({
          kind: 'answer',
          itemId,
          isRight: ok,
          isPractice: kind === 'practice',
          isRepeat: repeat,
          ...(lessonId && { lessonId }),
          ...attempt,
          ...version,
        }),
      );
    },
    setKnown: (itemId: ItemId, isKnown: boolean) =>
      change(
        (current, now) => setKnown(current, itemId, isKnown, now),
        () => ({ kind: 'known', itemId, isKnown }),
      ),
    recordPlacementAnswer: ({ itemId, ok, attempt }: GivenAnswer) =>
      change(
        (current) => current,
        () => ({ kind: 'placement', itemId, isRight: ok, ...attempt, ...version }),
      ),
    /** The same result gives the same reward, so a page that renders twice can't count a lesson twice. */
    finishLesson(result: LessonResult): LessonReward {
      if (!rewards.has(result)) {
        const { lessonId, mistakes, play } = result;
        const isPractice = result.kind === 'practice';
        change(
          (current, now) => {
            const finished = finishLesson(current, result, course, now);
            rewards.set(result, finished.reward);
            return finished.progress;
          },
          (_, now) => ({
            kind: 'lesson',
            lessonId,
            isPractice,
            mistakes,
            day: dayOf(now),
            ...(play ?? { isHard: false }),
          }),
        );
        onStageEnd?.();
      }
      return rewards.get(result) as LessonReward;
    },
    leaveEarly: () => onStageEnd?.(),
    begin({ reason, level, dailyGoal }: { reason: LearningReason; level: number; dailyGoal: number }) {
      changeSettings({ dailyGoal, start: { reason, level } });
      onStageEnd?.();
    },
    setDailyGoal: (dailyGoal: number) => changeSettings({ dailyGoal }),
    setSoundEffects: (soundEffects: boolean) => changeSettings({ soundEffects }),
    setHaptics: (haptics: boolean) => changeSettings({ haptics }),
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
    const done = doneSteps(current, course);
    return {
      ...actions,
      progress,
      streak: streakAt(progress, now),
      xpToday: xpOn(progress, dayOf(now)),
      dueItems: dueItems(progress, course, now),
      weakItems: weakItems(progress, course),
      isDone: (lessonId) => done.has(lessonId),
      stepProgress: (lesson) => stepProgress(current, done, lesson),
      isOpen: (lesson, topic) => isOpen(current, done, lesson, topic),
    };
  }

  function publish() {
    snapshot = view();
    for (const listener of listeners) listener();
  }

  const changeSettings = (settings: Partial<Progress>) =>
    change(
      (current) => ({ ...current, ...settings }),
      (next) => ({ kind: 'settings', settings: settingsOf(next) }),
    );

  /** Returns the id of the event that goes to the server, if one does. */
  function change(
    update: (current: Progress, now: number) => Progress | null,
    describe?: (next: Progress, now: number) => EventDetails,
  ): string | null {
    let id: string | null = null;
    const now = clock();
    const shown = snapshot.progress;
    readOtherTabs();
    // Later than the last save even when the clock was set back, so that other tabs accept it and events stay in order.
    const updatedAt = Math.max(now, progress.updatedAt + 1);
    const note = (next: Progress) => {
      if (!describe || !outbox) return;
      id = crypto.randomUUID();
      outbox.add({ ...describe(next, now), id, at: isoTime(now) }, updatedAt, next.learner);
    };
    if (describe && progress.learner !== null && progress.learner !== shown.learner) {
      // Someone has just signed in in another tab. This was still done with the progress on the screen, so it isn't
      // part of theirs.
      const done = update(catchUp(shown, now), now);
      if (done) note(done);
      publish();
      return id;
    }
    const changed = update(catchUp(progress, now), now);
    if (!changed) return id;
    progress = { ...changed, updatedAt };
    note(progress);
    save();
    publish();
    return id;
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

  const allSent = () => !outbox || outbox.isEmpty();
  const replace = (theirs: Snapshot, isWanted: (ours: Progress) => boolean) =>
    change((current, now) => (isWanted(current) ? catchUp(progressFrom(theirs, current), now) : null));

  return {
    look,
    // Revisions of two learners have nothing to do with each other.
    takeOver: (theirs, isSomeoneElse = false) =>
      replace(theirs, (ours) =>
        theirs.learner !== ours.learner
          ? isSomeoneElse || allSent()
          : theirs.revision > ours.revision && allSent(),
      ),
    undoRefused: (theirs) => replace(theirs, (ours) => theirs.revision >= ours.revision && allSent()),
    forgetRevision: () => change((current) => ({ ...current, revision: 0 })),
    startAgain() {
      storage?.removeItem(FIRST_VERSION_KEY);
      change(blankProgress);
    },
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
