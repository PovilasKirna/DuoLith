// @vitest-environment node
import { describe, expect, test } from 'vitest';
import {
  checkedAnswers,
  currentStep,
  firstFive,
  progressShare,
  type Session,
  type SessionAction,
  sessionReducer,
  spoiltGold,
  startSession,
  stepsToRepeat,
} from '@/engine/session';
import type { Lesson, LessonKind, Play, Step } from '@/types';

const lessonOf = (kind: LessonKind): Lesson => ({
  id: 'raides-1',
  name: 'Lesson 1',
  kind,
  itemIds: [],
  topicId: 'raides',
  level: 1,
});
const typing = (itemId: string): Step => ({ type: 'typing', itemId, heard: true });
const FIRST: Play = { part: 1, parts: 3, isHard: false };
const start = (count: number, { hearts = 5, kind = 'new' as LessonKind, play = FIRST } = {}) =>
  startSession(
    lessonOf(kind),
    play,
    Array.from({ length: count }, (_, i) => typing(`item-${i}`)),
    hearts,
    1000,
  );

const run = (session: Session, ...actions: SessionAction[]) => actions.reduce(sessionReducer, session);
const mark = (ok: boolean): SessionAction => ({ type: 'check', verdict: { ok } });
const next: SessionAction = { type: 'continue', now: 61_400 };
const answer = (session: Session, ...oks: boolean[]) =>
  oks.reduce((state, ok) => run(state, mark(ok), next), session);

test('a lesson with only right answers', () => {
  const session = answer(start(3), true, true, true);
  expect(session.phase).toBe('finished');
  expect(session.result).toEqual({
    lessonId: 'raides-1',
    kind: 'new',
    answers: [0, 1, 2].map((i) => ({ itemId: `item-${i}`, ok: true })),
    mistakes: 0,
    seconds: 60,
    play: FIRST,
  });
});

test('a missed step comes back at the end until it is right, after one interlude', () => {
  let session = answer(start(2), false, true);
  expect(session.phase).toBe('interlude');
  expect(stepsToRepeat(session)).toBe(1);

  session = run(session, next);
  expect(session.phase).toBe('answering');
  expect(currentStep(session)).toEqual({ step: typing('item-0'), repeat: true });

  session = answer(session, false);
  expect(session.phase).toBe('answering');
  expect(currentStep(session)?.repeat).toBe(true);

  session = answer(session, true);
  expect(session.result).toMatchObject({
    mistakes: 2,
    answers: [
      { itemId: 'item-0', ok: false },
      { itemId: 'item-1', ok: true },
    ],
  });
});

test('actions that do not fit the phase change nothing', () => {
  const session = start(2);
  expect(run(session, next)).toBe(session);
  const checked = run(session, mark(true));
  expect(run(checked, mark(false))).toBe(checked);
});

test('the bar fills up as steps are put right', () => {
  const session = answer(start(4), true, false);
  expect(progressShare(session)).toBe(0.25);
  expect(progressShare(answer(run(answer(session, true, true), next), true))).toBe(1);
});

test('only the first five in a row of a lesson are special', () => {
  let session = answer(start(13), false, true, true, true, true);
  expect(firstFive(session)).toBe(false);
  session = run(session, mark(true));
  expect(firstFive(session)).toBe(true);
  session = run(session, next);
  expect(firstFive(session)).toBe(false);

  session = run(answer(session, false, true, true, true, true), mark(true));
  expect(session.run).toBe(5);
  expect(firstFive(session)).toBe(false);
});

test('only the first mistake of a hard lesson spoils the gold', () => {
  const hard = start(3, { play: { part: 3, parts: 3, isHard: true } });
  const missed = run(answer(hard, true), mark(false));
  expect(spoiltGold(run(hard, mark(true)))).toBe(false);
  expect(spoiltGold(missed)).toBe(true);
  expect(spoiltGold(run(missed, next))).toBe(false);
  expect(spoiltGold(run(missed, next, mark(false)))).toBe(false);
  expect(spoiltGold(run(start(3), mark(false)))).toBe(false);
});

describe('hearts', () => {
  test('a lesson stops when they run out, and goes on when one comes back', () => {
    const session = run(start(3, { hearts: 1 }), mark(false));
    expect(session).toMatchObject({ phase: 'checked', hearts: 0 });
    const out = run(session, next);
    expect(out.phase).toBe('outOfHearts');
    expect(run(out, mark(true))).toBe(out);
    const back = run(out, { type: 'hearts', hearts: 1 });
    expect(back.phase).toBe('answering');
    expect(currentStep(back)?.step).toEqual(typing('item-1'));
  });

  test('a repeat can cost one too', () => {
    const session = run(answer(start(1), false), next, mark(false));
    expect(session.hearts).toBe(3);
  });

  test('the interlude still comes after waiting for a heart', () => {
    const out = answer(start(1, { hearts: 1 }), false);
    expect(out.phase).toBe('outOfHearts');
    expect(run(out, { type: 'hearts', hearts: 1 }).phase).toBe('interlude');
  });

  test('a lesson cannot start without one', () => {
    expect(start(1, { hearts: 0 }).phase).toBe('outOfHearts');
  });

  test('practice never costs any', () => {
    const session = answer(start(2, { hearts: 0, kind: 'practice' }), false);
    expect(session).toMatchObject({ phase: 'answering', hearts: 0 });
  });
});

test('giving up listening changes this step and the ones to come', () => {
  const session = run(answer(start(3), false), { type: 'stopListening' });
  expect(session.queue.map(({ step }) => step.type === 'typing' && step.heard)).toEqual([
    true,
    false,
    false,
    false,
  ]);
});

test('what to save after a check', () => {
  const nothing = () => false;
  expect(checkedAnswers(start(1), nothing)).toEqual([]);
  expect(checkedAnswers(run(start(1), mark(false)), nothing)).toEqual([
    { itemId: 'item-0', ok: false, repeat: false },
  ]);

  const twice = startSession(lessonOf('new'), FIRST, [typing('a'), typing('b'), typing('a')], 5, 0);
  const second = run(twice, mark(false), next, mark(true), next, mark(true));
  expect(checkedAnswers(second, nothing)).toEqual([{ itemId: 'a', ok: true, repeat: true }]);

  const match = startSession(lessonOf('new'), FIRST, [{ type: 'match', itemIds: ['a', 'b'] }], 5, 0);
  const checked = run(match, mark(true));
  expect(checkedAnswers(checked, (id) => id === 'a')).toEqual([{ itemId: 'b', ok: true, repeat: false }]);
  expect(checked.answers).toEqual([]);
});
