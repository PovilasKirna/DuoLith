import type { LessonResult } from '@/app/services';
import type { ItemId, Lesson, Play, Step, Verdict } from '@/types';
import { withoutListening } from './steps';

export type SessionStep = { step: Step; repeat: boolean };

export type SessionPhase =
  /** The learner is working on the current step. */
  | 'answering'
  /** The current step has been marked, and `verdict` is set. */
  | 'checked'
  /** "Nearly done", shown once before the first repeat. */
  | 'interlude'
  /** Waits for a heart, then goes on with the current step. */
  | 'outOfHearts'
  /** `result` is set. */
  | 'finished';

export type Session = {
  lesson: Lesson;
  /** Which lesson of the step it is. Null for practice. */
  play: Play | null;
  phase: SessionPhase;
  /** The planned steps, then a repeat for every miss. */
  queue: SessionStep[];
  index: number;
  planned: number;
  verdict: Verdict | null;
  hearts: number;
  right: number;
  mistakes: number;
  /** Right answers since the last mistake. */
  run: number;
  answers: LessonResult['answers'];
  startedAt: number;
  interludeSeen: boolean;
  /** Whether they have had five in a row. */
  fiveSeen: boolean;
  result: LessonResult | null;
};

export type SessionAction =
  | { type: 'check'; verdict: Verdict }
  | { type: 'continue'; now: number }
  /** The learner's hearts changed outside this lesson: one grew back, or was won in practice. */
  | { type: 'hearts'; hearts: number }
  /** Turns the current and coming listening steps into reading and writing. */
  | { type: 'stopListening' };

export function startSession(
  lesson: Lesson,
  play: Play | null,
  steps: Step[],
  hearts: number,
  now: number,
): Session {
  if (!steps.length) throw new Error(`Lesson ${lesson.id} has no steps`);
  return enterStep({
    lesson,
    play,
    phase: 'answering',
    queue: steps.map((step) => ({ step, repeat: false })),
    index: 0,
    planned: steps.length,
    verdict: null,
    hearts,
    right: 0,
    mistakes: 0,
    run: 0,
    answers: [],
    startedAt: now,
    interludeSeen: false,
    fiveSeen: false,
    result: null,
  });
}

/** Chooses what to show before the current step, if anything. */
function enterStep(session: Session): Session {
  const base = { ...session, verdict: null };
  if (session.lesson.kind !== 'practice' && session.hearts <= 0) return { ...base, phase: 'outOfHearts' };
  if (session.queue[session.index]?.repeat && !session.interludeSeen)
    return { ...base, phase: 'interlude', interludeSeen: true };
  return { ...base, phase: 'answering' };
}

function check(session: Session, verdict: Verdict): Session {
  const current = session.queue[session.index];
  if (session.phase !== 'answering' || !current) return session;
  const { step, repeat } = current;
  const { ok } = verdict;
  const marked: Session = {
    ...session,
    phase: 'checked',
    verdict,
    answers:
      repeat || step.type === 'match' ? session.answers : [...session.answers, { itemId: step.itemId, ok }],
  };
  if (ok) return { ...marked, right: session.right + 1, run: session.run + 1 };
  return {
    ...marked,
    queue: [...session.queue, { step, repeat: true }],
    mistakes: session.mistakes + 1,
    run: 0,
    hearts: session.lesson.kind === 'practice' ? session.hearts : Math.max(0, session.hearts - 1),
  };
}

function finish(session: Session, now: number): Session {
  const { lesson, play, answers, mistakes, startedAt } = session;
  const seconds = Math.max(0, Math.round((now - startedAt) / 1000));
  return {
    ...session,
    phase: 'finished',
    verdict: null,
    result: { lessonId: lesson.id, kind: lesson.kind, answers, mistakes, seconds, play },
  };
}

export function sessionReducer(session: Session, action: SessionAction): Session {
  switch (action.type) {
    case 'check':
      return check(session, action.verdict);
    case 'continue':
      if (session.phase === 'interlude') return { ...session, phase: 'answering' };
      if (session.phase !== 'checked') return session;
      return session.index + 1 < session.queue.length
        ? enterStep({
            ...session,
            index: session.index + 1,
            fiveSeen: session.fiveSeen || session.run === FIVE,
          })
        : finish(session, action.now);
    case 'hearts': {
      const updated = { ...session, hearts: action.hearts };
      return session.phase === 'outOfHearts' ? enterStep(updated) : updated;
    }
    case 'stopListening':
      return {
        ...session,
        queue: session.queue.map((entry, i) =>
          i < session.index ? entry : { ...entry, step: withoutListening(entry.step) },
        ),
      };
  }
}

export const currentStep = (session: Session): SessionStep | undefined => session.queue[session.index];

/** From 0 to 1. Every step counts once it is right, so a miss holds the bar back until its repeat. */
export const progressShare = (session: Session) => session.right / session.planned;

const FIVE = 5;

/** Whether the answer that was just checked is the fifth right one in a row, for the first time in this lesson. */
export const firstFive = ({ phase, run, fiveSeen }: Session) =>
  phase === 'checked' && run === FIVE && !fiveSeen;

/** Whether the answer that was just checked is the first mistake of a hard lesson. */
export const spoiltGold = ({ play, phase, verdict, mistakes }: Session) =>
  !!play?.isHard && phase === 'checked' && !verdict?.ok && mistakes === 1;

/** How many different steps are still to be put right, for the interlude. */
export const stepsToRepeat = (session: Session) =>
  session.queue.slice(session.index).filter((entry) => entry.repeat).length;

export type CheckedAnswer = { itemId: ItemId; ok: boolean; repeat: boolean };

/**
 * What to save after a check. Another question about a line that was already asked is a repeat too. Matching pairs
 * only counts for words the learner hasn't met before.
 */
export function checkedAnswers(session: Session, isKnown: (id: ItemId) => boolean): CheckedAnswer[] {
  const current = currentStep(session);
  if (session.phase !== 'checked' || !session.verdict || !current) return [];
  const { step, repeat } = current;
  const { ok } = session.verdict;
  if (step.type === 'match')
    return ok ? step.itemIds.filter((id) => !isKnown(id)).map((itemId) => ({ itemId, ok, repeat })) : [];
  const timesAsked = session.answers.filter((answer) => answer.itemId === step.itemId).length;
  return [{ itemId: step.itemId, ok, repeat: repeat || timesAsked > 1 }];
}
