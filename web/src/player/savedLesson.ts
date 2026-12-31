import type { Course, LessonReward } from '@/app/services';
import { type Session, type SessionPhase, sessionReducer } from '@/engine/session';
import { itemsIn } from '@/engine/steps';

/*
 * The lesson that is open in this tab, so that a refresh goes on where it stopped. Phones also reload a tab that was
 * in the background for a while. It belongs to one visit of the page: starting the same lesson again starts it anew.
 */
export const LESSON_KEY = 'gandrius-lesson';
/** The practice that wins a heart back, while the lesson above waits for it. */
export const HEART_KEY = 'gandrius-heart-practice';
/** Raise it when what is saved changes shape. A lesson saved by an older app then starts again. */
const VERSION = 3;
const PHASES: SessionPhase[] = ['answering', 'checked', 'interlude', 'outOfHearts', 'finished'];

export type SavedLesson = {
  session: Session;
  /** Set once the lesson has been counted, so that a refresh of the results doesn't count it twice. */
  reward: LessonReward | null;
  /** Set once they went on from the results, so that a refresh doesn't show the end of the section again. */
  isLeft?: boolean;
};

/** When storage is full or blocked, a refresh starts the lesson again. */
export function saveLesson(visit: string, course: Course, saved: SavedLesson, key = LESSON_KEY) {
  try {
    // First, so that a full storage isn't left with an older state, which would count a finished lesson again.
    sessionStorage.removeItem(key);
    sessionStorage.setItem(
      key,
      JSON.stringify({ version: VERSION, visit, lines: linesIn(saved.session, course), ...saved }),
    );
  } catch {}
}

export function forgetLesson(key: string) {
  try {
    sessionStorage.removeItem(key);
  } catch {}
}

/** All that the lines of the exercises have, such as the forms of a table. Throws when the course has dropped one. */
const linesIn = ({ queue }: Session, course: Course): string[] =>
  queue.flatMap(({ step }) => itemsIn(step).map(course.item)).map((item) => JSON.stringify(item));

export function savedLesson(visit: string, course: Course, key = LESSON_KEY): SavedLesson | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (saved?.version !== VERSION || saved.visit !== visit) return null;
    const { session, reward, isLeft } = saved as SavedLesson;
    if (!session.queue[session.index] || !PHASES.includes(session.phase)) return null;
    if (session.phase === 'finished' && !session.result) return null;
    // In a newer version of the course, an exercise may no longer have the tiles for its answer.
    const same = () => linesIn(session, course).join() === saved.lines.join();
    if (session.phase !== 'finished' && !same()) return null;
    // An answer that was already marked has been saved, so the next question comes up.
    const marked = session.phase === 'checked';
    return {
      session: marked ? sessionReducer(session, { type: 'continue', now: Date.now() }) : session,
      reward,
      isLeft,
    };
  } catch {
    return null;
  }
}
