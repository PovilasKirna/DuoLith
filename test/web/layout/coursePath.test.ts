import { course } from '@test/helpers/engine';
import { describe, expect, test } from 'vitest';
import type { ProgressStore, StepProgress } from '@/app/services';
import { blankProgress } from '@/engine/progress';
import { currentLesson, homeLevel, lessonsIn, placeOf, stepState, topicBefore } from '@/layout/coursePath';
import type { Lesson, Progress } from '@/types';

type ProgressOf = ProgressStore['stepProgress'];

/** These are done, and nothing else was started. */
const among =
  (...ids: string[]): ProgressOf =>
  ({ id, parts = 1 }) => ({ partsDone: 0, parts, isDone: ids.includes(id), isGold: false });
const started =
  (startedId: string, ...done: string[]): ProgressOf =>
  (lesson) => ({ ...among(...done)(lesson), ...(lesson.id === startedId && { partsDone: 1 }) });
const [first] = course.levels;
if (!first) throw new Error('No levels');
const lessons = lessonsIn(first);
const all = lessons.map(({ id }) => id);

test('the current step follows the last finished one, also after a jump', () => {
  expect(currentLesson(lessons, among())?.id).toBe('raides-1');
  expect(currentLesson(lessons, among('raides-1'))?.id).toBe('raides-p1');
  expect(currentLesson(lessons, among('raides-1', 'seima-1'))?.id).toBe('seima-p1');
});

test('a step that was started says where someone is, as a finished one does', () => {
  expect(currentLesson(lessons, started('seima-1', 'raides-1'))?.id).toBe('seima-1');
  expect(home(started('parduotuve-1'))).toBe(2);
});

test('a new topic before the furthest step sends nobody back', () => {
  const older = lessons.filter(({ topicId }) => topicId !== 'labas');
  const done = among(...older.slice(0, 8).map(({ id }) => id));
  expect(currentLesson(lessons, done)).toEqual(currentLesson(older, done));
});

test('at the end of a level, the steps that were skipped come next', () => {
  expect(currentLesson(lessons, among(...all.slice(3)))?.id).toBe(all[0]);
  expect(currentLesson(lessons, among(...all))).toBeNull();
});

const home = (stepProgress: ProgressOf, start: Progress['start'] = null) =>
  homeLevel(course, { stepProgress, progress: { ...blankProgress(), start } });

test('the level from the first visit counts until a step is started', () => {
  const start = { reason: 'work', level: 4 } as const;
  expect(home(among(), start)).toBe(4);
  expect(home(among('raides-1'), start)).toBe(1);
});

test('a finished level leads to the next one', () => {
  expect(home(among())).toBe(1);
  expect(home(among(...all.slice(1)))).toBe(1);
  expect(home(among(...all))).toBe(2);
  const everything = course.levels.flatMap((level) => lessonsIn(level)).map(({ id }) => id);
  expect(home(among(...everything))).toBe(7);
});

test('a new topic in the last finished level comes next, until the next level is started', () => {
  const isOlder = ({ topicId }: Lesson) => topicId !== 'labas';
  const older = lessons.filter(isOlder).map(({ id }) => id);
  const further = course.levels[1]?.topics[0]?.lessons[0]?.id ?? '';
  expect(home(among(...older))).toBe(1);
  expect(currentLesson(lessons, among(...older))?.topicId).toBe('labas');
  expect(home(among(...older, further))).toBe(2);
});

describe('how a step looks', () => {
  const [raides, labas, seima] = first.topics;
  if (!raides || !labas || !seima) throw new Error('No sections');
  const [step] = raides.lessons;
  if (!step) throw new Error('No steps');
  const progress: StepProgress = { partsDone: 0, parts: 3, isDone: false, isGold: false };
  const nowhere = { current: null, place: 'now', isOpen: false, isFirst: false } as const;

  test('gold comes before done, and done before the place on the path', () => {
    const here = { ...nowhere, current: step };
    expect(stepState(step, { ...progress, isDone: true, isGold: true }, here)).toBe('gold');
    expect(stepState(step, { ...progress, isDone: true }, here)).toBe('done');
    expect(stepState(step, progress, here)).toBe('current');
  });

  test('only the first step of the next section can be jumped to', () => {
    const next = { ...nowhere, place: 'next', isOpen: true } as const;
    expect(stepState(step, progress, { ...next, isFirst: true })).toBe('jump');
    expect(stepState(step, progress, next)).toBe('locked');
    expect(stepState(step, progress, { ...next, place: 'later', isFirst: true })).toBe('locked');
  });

  test('sections that were skipped stay open', () => {
    const skipped = { ...nowhere, place: 'earlier' } as const;
    expect(stepState(step, progress, { ...skipped, isOpen: true })).toBe('open');
    expect(stepState(step, progress, skipped)).toBe('locked');
  });

  test('a section is before, at, right after or further than where someone is', () => {
    const places = (progressOf: ProgressOf) => first.topics.map((topic) => placeOf(topic, first, progressOf));
    expect(places(among('labas-1')).slice(0, 4)).toEqual(['earlier', 'now', 'next', 'later']);
    expect(places(among()).slice(0, 3)).toEqual(['now', 'next', 'later']);
    expect(new Set(places(among(...all)))).toEqual(new Set(['earlier']));
  });

  test('skipped sections stay open when the end of the level leads back to the first of them', () => {
    const last = lessonsIn(first).at(-1)?.id ?? '';
    const [now, ...others] = first.topics.map((topic) => placeOf(topic, first, among(last)));
    expect(now).toBe('now');
    expect(new Set(others)).toEqual(new Set(['earlier']));
  });

  test('the section before can be in the level before', () => {
    expect(topicBefore(course, raides.id)).toBeUndefined();
    expect(topicBefore(course, seima.id)).toBe(labas);
    expect(topicBefore(course, course.levels[1]?.topics[0]?.id ?? '')).toBe(first.topics.at(-1));
  });
});
