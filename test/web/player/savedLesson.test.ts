import { gerti, wordItem } from '@test/helpers/engine';
import { fakeCourse } from '@test/helpers/fakes';
import { beforeEach, expect, test, vi } from 'vitest';
import { createCourse } from '@/engine/course';
import { type Session, sessionReducer, startSession } from '@/engine/session';
import { forgetLesson, HEART_KEY, LESSON_KEY, savedLesson, saveLesson } from '@/player/savedLesson';
import type { Lesson, Step, Table, Word } from '@/types';

const course = fakeCourse();
const lesson: Lesson = {
  id: 'practice',
  name: 'Practice',
  kind: 'practice',
  itemIds: ['w-kate', 'w-suo'],
  topicId: null,
  level: null,
};
const steps: Step[] = lesson.itemIds.map((itemId) => ({ type: 'typing', itemId, heard: false }));
const answered = (session: Session, ok: boolean) =>
  sessionReducer(session, { type: 'check', verdict: { ok } });
const goOn = (session: Session) => sessionReducer(session, { type: 'continue', now: 5 });
const started = startSession(lesson, null, steps, 5, 0);

beforeEach(() => sessionStorage.clear());

test('an open question comes back as it was, but only on the same visit', () => {
  const second = goOn(answered(started, true));
  saveLesson('a', course, { session: second, reward: null });
  expect(savedLesson('a', course)).toEqual({ session: second, reward: null });
  expect(savedLesson('b', course)).toBeNull();
});

test('after a marked answer the next step comes up, and a miss still comes back', () => {
  saveLesson('a', course, { session: answered(started, false), reward: null });
  const session = savedLesson('a', course)?.session;
  expect(session).toMatchObject({ phase: 'answering', index: 1, mistakes: 1, verdict: null });
  expect(session?.queue).toHaveLength(3);
});

test('after the last answer the results come up', () => {
  const last = answered(goOn(answered(started, true)), true);
  saveLesson('a', course, { session: last, reward: null });
  expect(savedLesson('a', course)?.session).toMatchObject({ phase: 'finished', result: { mistakes: 0 } });
});

test('starts again when what was saved can’t be used', () => {
  const gone: Step[] = [
    { type: 'typing', itemId: 'w-gone', heard: false },
    { type: 'match', itemIds: ['w-kate', 'w-gone'] },
    { type: 'picture', itemId: 'w-kate', options: ['w-kate', 'w-gone'] },
    { type: 'word', itemId: 'w-kate', options: ['w-kate', 'w-gone'] },
  ];
  const before = createCourse({
    levels: [],
    items: [...course.items, wordItem('w-gone', 'nieko', 'nothing')],
  });
  for (const step of gone) {
    saveLesson('a', before, { session: { ...started, queue: [{ step, repeat: false }] }, reward: null });
    expect(savedLesson('a', course), step.type).toBeNull();
  }
  for (const index of [2, -1, undefined]) {
    saveLesson('a', course, { session: { ...started, index } as Session, reward: null });
    expect(savedLesson('a', course), `index ${index}`).toBeNull();
  }
  for (const phase of ['unknown', undefined, 'finished']) {
    saveLesson('a', course, { session: { ...started, phase } as Session, reward: null });
    expect(savedLesson('a', course), `phase ${phase}`).toBeNull();
  }
  sessionStorage.setItem(LESSON_KEY, '{"version":3,"visit":"a"}');
  expect(savedLesson('a', course)).toBeNull();
  sessionStorage.setItem(LESSON_KEY, 'broken');
  expect(savedLesson('a', course)).toBeNull();
});

test('starts again when a line has changed, unless only the results are left', () => {
  const changed = (changes: Partial<Word>) => {
    const dog = { ...(course.item('w-suo') as Word), ...changes };
    return createCourse({ levels: [], items: course.items.map((item) => (item.id === dog.id ? dog : item)) });
  };
  saveLesson('a', course, { session: started, reward: null });
  expect(savedLesson('a', changed({}))?.session).toEqual(started);
  expect(savedLesson('a', changed({ lt: 'šunelis' }))).toBeNull();
  expect(savedLesson('a', changed({ en: 'doggy' }))).toBeNull();
  expect(savedLesson('a', changed({ syllables: { parts: ['šu', 'o'], louder: 1 } }))).toBeNull();

  const finished = goOn(answered(goOn(answered(started, true)), true));
  saveLesson('a', course, { session: finished, reward: null });
  expect(savedLesson('a', changed({ en: 'doggy' }))?.session).toEqual(finished);
});

test('starts again when a table is about another time now', () => {
  const step: Step = {
    type: 'table',
    itemId: gerti.id,
    gaps: [1, 3, 4],
    tiles: ['geri', 'geriame', 'geriate', 'gerk'],
  };
  const withTable = (table: Table) => createCourse({ levels: [], items: [table] });
  const session = { ...started, queue: [{ step, repeat: false }] };
  saveLesson('a', withTable(gerti), { session, reward: null });
  expect(savedLesson('a', withTable({ ...gerti }))?.session).toEqual(session);
  const past: Table = { ...gerti, form: 'past', forms: ['gėriau', 'gėrei', 'gėrė', 'gėrėme', 'gėrėte'] };
  expect(savedLesson('a', withTable(past))).toBeNull();
});

test('a practice for a heart is kept next to the lesson it interrupts', () => {
  const second = goOn(answered(started, true));
  saveLesson('a', course, { session: started, reward: null });
  saveLesson('a', course, { session: second, reward: null }, HEART_KEY);
  expect(savedLesson('a', course)?.session).toEqual(started);
  expect(savedLesson('a', course, HEART_KEY)?.session).toEqual(second);
  forgetLesson(HEART_KEY);
  expect(savedLesson('a', course, HEART_KEY)).toBeNull();
  expect(savedLesson('a', course)?.session).toEqual(started);
});

test('a full or blocked storage only loses the refresh, and keeps no older state', () => {
  saveLesson('a', course, { session: started, reward: null });
  const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  expect(() => saveLesson('a', course, { session: started, reward: null })).not.toThrow();
  expect(savedLesson('a', course)).toBeNull();
  blocked.mockRestore();
});
