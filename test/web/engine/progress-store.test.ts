import { answered, course } from '@test/helpers/engine';
import { snapshotOf } from '@test/helpers/snapshot';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { LessonResult } from '@/app/services';
import { createOutbox } from '@/engine/outbox';
import { blankProgress, dayOf, HEART_EVERY } from '@/engine/progress';
import {
  createProgressStore,
  FIRST_VERSION_KEY,
  PROGRESS_KEY,
  useProgressStore,
} from '@/engine/progress-store';

const NOW = new Date(2026, 11, 29, 18, 30).getTime();
const open = (storage?: Storage) => createProgressStore({ course, ...(storage && { storage }) });
const saved = () => JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? 'null');
const result = (lessonId = 'raides-1'): LessonResult => ({
  lessonId,
  kind: 'new',
  answers: [],
  mistakes: 0,
  seconds: 1,
  play: null,
});

const FIRST_VERSION = {
  done: { 'raides-1': 2 },
  xp: 35,
  days: { [dayOf(NOW, 1)]: 25, [dayOf(NOW)]: 10 },
  hearts: 3,
  healAt: NOW + 60_000,
  items: { 'w-kate': { s: 2, due: NOW + 5 }, 'w-suo': { s: 0, due: 0 } },
  goal: 30,
  sound: false,
  at: NOW - 5000,
};

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('an answer in the placement test costs no heart and is no practice', () => {
  const store = open();
  store.getSnapshot().recordPlacementAnswer(answered('w-kate', false));
  expect(store.getSnapshot().progress).toMatchObject({ hearts: 5, items: {} });
});

test('a component sees every change', () => {
  const store = open();
  const { result: hook } = renderHook(() => useProgressStore(store));
  expect(hook.current.progress).toEqual(blankProgress());
  act(() => void hook.current.finishLesson(result()));
  expect(hook.current).toMatchObject({ streak: 1, xpToday: 15 });
  expect(hook.current.isDone('raides-1')).toBe(true);
  act(() => hook.current.recordAnswer(answered('w-kate', false), 'new'));
  expect(hook.current).toMatchObject({ dueItems: ['w-kate'], weakItems: ['w-kate'] });
  act(() => {
    hook.current.setDailyGoal(50);
    hook.current.setSoundEffects(false);
  });
  expect(hook.current.progress).toMatchObject({ dailyGoal: 50, soundEffects: false, hearts: 4 });
});

test('progress is there after a reload', () => {
  open().getSnapshot().finishLesson(result());
  expect(open().getSnapshot()).toMatchObject({ xpToday: 15, streak: 1 });
});

test('a started step and gold are there after a reload, and progress from before has neither', () => {
  const play = { part: 1, parts: 3, isHard: false };
  open()
    .getSnapshot()
    .finishLesson({ ...result(), play });
  open()
    .getSnapshot()
    .finishLesson({ ...result('labas-r'), play: { part: 1, parts: 1, isHard: true } });
  expect(open().getSnapshot().progress).toMatchObject({
    partsDone: { 'raides-1': 1 },
    goldAt: { 'labas-r': NOW },
  });

  const { partsDone, goldAt, ...before } = { ...blankProgress(), lessonsDone: { 'raides-1': 1 } };
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(before));
  expect(open().getSnapshot().progress).toEqual({ ...before, partsDone: {}, goldAt: {} });
});

test('the server hears which lesson of the step it was, and where each answer was given', () => {
  const outbox = createOutbox(localStorage);
  const store = createProgressStore({ course, courseVersion: 7, outbox }).getSnapshot();
  const id = store.recordAnswer({ ...answered('w-kate', true), lessonId: 'raides-1' }, 'new');
  store.finishLesson({ ...result(), play: { part: 3, parts: 3, isHard: true } });
  store.finishLesson({ ...result('practice'), kind: 'practice' });

  store.recordPlacementAnswer(answered('w-kate', true));

  const [answer, lesson, practice, placement] = [...outbox.oldest(4).values()];
  expect(answer).toMatchObject({ kind: 'answer', id, lessonId: 'raides-1', courseVersion: 7 });
  expect(placement).toMatchObject({ kind: 'placement', courseVersion: 7 });
  expect(lesson).toMatchObject({ lessonId: 'raides-1', part: 3, parts: 3, isHard: true });
  expect(practice).toMatchObject({ lessonId: 'practice', isHard: false });
  expect(practice).not.toHaveProperty('part');
});

test('the same result counts once', () => {
  const store = open();
  const once = result();
  expect(store.getSnapshot().finishLesson(once)).toBe(store.getSnapshot().finishLesson(once));
  expect(store.getSnapshot().xpToday).toBe(15);
});

test('hearts grow back and the listening pause ends while the page is open', () => {
  const store = open();
  const { result: hook } = renderHook(() => useProgressStore(store));
  act(() => {
    hook.current.recordAnswer(answered('w-kate', false), 'new');
    hook.current.recordAnswer(answered('w-suo', false), 'new');
    hook.current.pauseListening();
  });
  expect(hook.current.progress.noListeningUntil).toBe(NOW + 3_600_000);
  act(() => void vi.advanceTimersByTime(HEART_EVERY));
  expect(hook.current.progress.hearts).toBe(4);
  act(() => void vi.advanceTimersByTime(HEART_EVERY));
  expect(hook.current.progress).toMatchObject({ hearts: 5, noListeningUntil: null });
});

describe('progress from the first version', () => {
  beforeEach(() => localStorage.setItem(FIRST_VERSION_KEY, JSON.stringify(FIRST_VERSION)));

  test('is brought over, and the old copy stays', () => {
    const { progress, streak } = open().getSnapshot();
    expect(progress).toEqual({
      ...blankProgress(),
      lessonsDone: { 'raides-1': 2 },
      xpByDay: FIRST_VERSION.days,
      dailyGoal: 30,
      hearts: 3,
      nextHeartAt: NOW + 60_000,
      items: { 'w-kate': { strength: 2, dueAt: NOW + 5 }, 'w-suo': { strength: 0, dueAt: 0 } },
      soundEffects: false,
      updatedAt: NOW - 5000,
    });
    expect(streak).toBe(2);
    expect(JSON.parse(localStorage.getItem(FIRST_VERSION_KEY) ?? '')).toEqual(FIRST_VERSION);
    expect(saved()).toEqual(progress);
  });

  test('only once', () => {
    open().getSnapshot().setDailyGoal(10);
    localStorage.setItem(FIRST_VERSION_KEY, JSON.stringify({ ...FIRST_VERSION, goal: 50, at: NOW + 9 }));
    expect(open().getSnapshot().progress.dailyGoal).toBe(10);
  });
});

test('keeps the answers from the first visit', () => {
  open().getSnapshot().begin({ reason: 'family', level: 3, dailyGoal: 30 });
  expect(open().getSnapshot().progress).toMatchObject({
    dailyGoal: 30,
    start: { reason: 'family', level: 3 },
  });
});

describe('damaged storage', () => {
  test.each(['', '{', 'null', '[]', '"text"', '7'])('starts afresh from %j', (text) => {
    localStorage.setItem(PROGRESS_KEY, text);
    localStorage.setItem(FIRST_VERSION_KEY, text);
    expect(open().getSnapshot().progress).toEqual(blankProgress());
  });

  test('keeps the parts that make sense', () => {
    const damaged = {
      lessonsDone: { 'raides-1': 1, 'raides-2': 'yes' },
      xpByDay: [1],
      dailyGoal: -1,
      hearts: 99,
      nextHeartAt: 'soon',
      items: { 'w-kate': { strength: 3 }, 'w-suo': { strength: 10, dueAt: 1 }, 'w-zuvis': null },
      soundEffects: 'maybe',
      start: { reason: 'because', level: 2 },
    };
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(damaged));
    expect(open().getSnapshot().progress).toEqual({
      ...blankProgress(),
      lessonsDone: { 'raides-1': 1 },
      items: { 'w-kate': { strength: 3, dueAt: 0 } },
    });
  });
});

test('what they know is saved, and goes to the server', () => {
  const items = { 'w-kate': { strength: 3, dueAt: NOW } };
  localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...blankProgress(), items }));
  const outbox = createOutbox(localStorage);
  const store = createProgressStore({ course, outbox });

  store.getSnapshot().setKnown('w-kate', true);

  expect(open().getSnapshot().progress.items).toEqual({
    'w-kate': { strength: 3, dueAt: NOW, knownAt: NOW },
  });
  expect([...outbox.oldest(9).values()]).toMatchObject([{ kind: 'known', itemId: 'w-kate', isKnown: true }]);
  expect(store.getSnapshot().dueItems).toEqual([]);
});

test('takes over what they said they know from the server', () => {
  const dueAt = new Date(NOW + 1000).toISOString();
  const items = {
    'w-kate': { strength: 2, dueAt, knownAt: new Date(NOW).toISOString() },
    'w-suo': { strength: 2, dueAt, knownAt: null },
  };
  const store = open();
  store.takeOver({ ...snapshotOf('guest'), items });
  expect(store.getSnapshot().progress.items).toEqual({
    'w-kate': { strength: 2, dueAt: NOW + 1000, knownAt: NOW },
    'w-suo': { strength: 2, dueAt: NOW + 1000 },
  });
});

test('keeps the highest strength, and nothing above it', () => {
  const items = { 'w-kate': { strength: 9, dueAt: NOW } };
  const saved = { ...items, 'w-suo': { strength: 10, dueAt: NOW } };
  localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...blankProgress(), items: saved }));
  expect(open().getSnapshot().progress.items).toEqual(items);
});

test('full or blocked storage keeps progress while the page is open', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError');
  });
  const store = open();
  store.getSnapshot().finishLesson(result());
  store.getSnapshot().finishLesson(result('raides-2'));
  expect(store.getSnapshot().xpToday).toBe(30);

  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('No', 'SecurityError');
  });
  const blocked = open();
  blocked.getSnapshot().setDailyGoal(50);
  expect(blocked.getSnapshot().progress.dailyGoal).toBe(50);
});

describe('two tabs', () => {
  test('add to each other, even before the browser has told them', () => {
    const one = open();
    const two = open();
    one.getSnapshot().finishLesson(result('raides-1'));
    two.getSnapshot().finishLesson(result('labas-1'));
    one.getSnapshot().recordAnswer(answered('w-kate', true), 'new');
    expect(Object.keys(one.getSnapshot().progress.lessonsDone)).toEqual(['raides-1', 'labas-1']);
    expect(saved().xpByDay).toEqual({ [dayOf(NOW)]: 30 });
  });

  test('an idle tab follows the other one', () => {
    const idle = open();
    const { result: hook } = renderHook(() => useProgressStore(idle));
    open().getSnapshot().finishLesson(result());
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: PROGRESS_KEY })));
    expect(hook.current.xpToday).toBe(15);
  });

  test('what was done with someone’s progress on the screen is theirs, also when another has just signed in', () => {
    const outbox = createOutbox(localStorage);
    const store = createProgressStore({ course, outbox });
    store.takeOver(snapshotOf('guest'));
    open().takeOver(snapshotOf('ona'), true);
    const { finishLesson: finish } = store.getSnapshot();
    expect(finish(result()).xp).toBeGreaterThan(0);
    expect(outbox.some((_, by) => by === 'guest')).toBe(true);
    expect(outbox.some((_, by) => by !== 'guest')).toBe(false);
    expect(store.getSnapshot().progress).toMatchObject({ learner: 'ona', lessonsDone: {} });
    expect(saved()).toMatchObject({ learner: 'ona', lessonsDone: {} });
  });

  test('clearing the storage elsewhere does not lose what is on the screen', () => {
    const store = open();
    store.getSnapshot().finishLesson(result());
    localStorage.clear();
    store.getSnapshot().setDailyGoal(10);
    expect(saved()).toMatchObject({ dailyGoal: 10, lessonsDone: { 'raides-1': 1 } });
  });
});
