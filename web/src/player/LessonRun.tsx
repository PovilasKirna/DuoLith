import { type ReactNode, useEffect, useReducer } from 'react';
import { useCourse, useProgress, useSound } from '@/app/services';
import {
  checkedAnswers,
  currentStep,
  progressShare,
  type Session,
  sessionReducer,
  startSession,
} from '@/engine/session';
import { buildSteps, stepContext } from '@/engine/steps';
import { SpeechMemory } from '@/exercises/speech';
import type { Attempt, Item, Lesson, Verdict } from '@/types';
import { LessonPlayer } from './LessonPlayer';

type Props = {
  lesson: Lesson;
  wrongOptions?: Item[];
  /** Phrases are typed as heard. */
  byEar?: boolean;
  /** Goes on with this session instead of starting one. */
  saved?: Session;
  /** Called with every new state of the session. */
  onChange?: (session: Session) => void;
  onQuit: () => void;
  /**
   * The full-screen page for a phase without an exercise: interlude, outOfHearts or finished. `goOn` leaves the
   * interlude; the lesson goes on by itself when the learner has a heart again.
   */
  renderPhase: (session: Session, goOn: () => void) => ReactNode;
};

/** Plays a lesson from its first step to its result, and saves every answer. Give it a `key` to start another. */
export function LessonRun({
  lesson,
  wrongOptions,
  byEar = false,
  saved,
  onChange,
  onQuit,
  renderPhase,
}: Props) {
  const course = useCourse();
  const sound = useSound();
  const store = useProgress();
  const { hearts, items } = store.progress;
  const [session, dispatch] = useReducer(
    sessionReducer,
    null,
    () =>
      saved ??
      startSession(
        lesson,
        buildSteps(lesson, { ...stepContext({ course, sound, progress: store }), wrongOptions, byEar }),
        hearts,
        Date.now(),
      ),
  );

  useEffect(() => sound.preload(lesson.itemIds), [sound, lesson]);
  useEffect(() => dispatch({ type: 'hearts', hearts }), [hearts]);
  useEffect(() => onChange?.(session), [onChange, session]);

  const check = (verdict: Verdict, attempt: Attempt) => {
    const action = { type: 'check', verdict } as const;
    for (const { itemId, ok, repeat } of checkedAnswers(sessionReducer(session, action), (id) => id in items))
      store.recordAnswer({ itemId, ok, repeat, attempt }, lesson.kind);
    dispatch(action);
  };
  const goOn = () => dispatch({ type: 'continue', now: Date.now() });
  const current = currentStep(session);

  return (
    <SpeechMemory>
      {current && (session.phase === 'answering' || session.phase === 'checked') ? (
        <LessonPlayer
          step={current.step}
          position={session.index}
          repeat={current.repeat}
          repeatsMisses
          progress={progressShare(session)}
          hearts={lesson.kind === 'practice' ? null : session.hearts}
          run={session.run}
          verdict={session.verdict}
          onCheck={check}
          onContinue={goOn}
          onQuit={onQuit}
          onPauseListening={() => {
            store.pauseListening();
            dispatch({ type: 'stopListening' });
          }}
        />
      ) : (
        renderPhase(session, goOn)
      )}
    </SpeechMemory>
  );
}
