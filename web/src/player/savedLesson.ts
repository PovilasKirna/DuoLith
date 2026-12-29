import type { Course, LessonReward } from '@/app/services';
import { type Session, sessionReducer } from '@/engine/session';
import type { ItemId, Step } from '@/types';

/*
 * The lesson that is open in this tab, so that a refresh goes on where it stopped. Phones also reload a tab that was
 * in the background for a while. It belongs to one visit of the page: starting the same lesson again starts it anew.
 */
export const LESSON_KEY = 'gandrius-lesson';
/** Raise it when `Session` changes shape. A lesson saved by an older app then starts again. */
const VERSION = 1;

export type SavedLesson = {
  session: Session;
  /** Set once the lesson has been counted, so that a refresh of the results doesn't count it twice. */
  reward: LessonReward | null;
};

/** When storage is full or blocked, a refresh starts the lesson again. */
export function saveLesson(visit: string, saved: SavedLesson) {
  try {
    // First, so that a full storage isn't left with an older state, which would count a finished lesson again.
    sessionStorage.removeItem(LESSON_KEY);
    sessionStorage.setItem(LESSON_KEY, JSON.stringify({ version: VERSION, visit, ...saved }));
  } catch {}
}

/** Every line that an exercise looks up. The other options can come from outside the lesson. */
function itemsIn(step: Step): ItemId[] {
  if (step.type === 'match') return step.itemIds;
  if (step.type === 'picture' || step.type === 'word') return [step.itemId, ...step.options];
  return [step.itemId];
}

export function savedLesson(visit: string, course: Course): SavedLesson | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(LESSON_KEY) ?? 'null');
    if (saved?.version !== VERSION || saved.visit !== visit) return null;
    const { session, reward } = saved as SavedLesson;
    if (!session.queue[session.index]) return null;
    // A new version of the course may have dropped a line. Looking it up throws.
    for (const { step } of session.queue) for (const id of itemsIn(step)) course.item(id);
    // An answer that was already marked has been saved, so the next question comes up.
    const marked = session.phase === 'checked';
    return {
      session: marked ? sessionReducer(session, { type: 'continue', now: Date.now() }) : session,
      reward,
    };
  } catch {
    return null;
  }
}
