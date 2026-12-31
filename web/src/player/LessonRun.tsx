import { type ReactNode, useEffect, useReducer, useState } from 'react';
import { useCourse, useProgress, useSound } from '@/app/services';
import { nextPlay } from '@/engine/plan';
import {
  checkedAnswers,
  currentStep,
  firstFive,
  progressShare,
  type Session,
  sessionReducer,
  spoiltGold,
  startSession,
} from '@/engine/session';
import { buildSteps, itemsIn, type PracticeWay, stepContext } from '@/engine/steps';
import { SpeechMemory } from '@/exercises/speech';
import { useMoment } from '@/moments/useMoment';
import type { Attempt, Item, Lesson, Verdict } from '@/types';
import { LessonPlayer } from './LessonPlayer';

type Props = {
  lesson: Lesson;
  wrongOptions?: Item[];
  /** Asks for the long lesson without help, for gold. */
  hard?: boolean;
  way?: PracticeWay;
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
  hard = false,
  way,
  saved,
  onChange,
  onQuit,
  renderPhase,
}: Props) {
  const course = useCourse();
  const sound = useSound();
  const store = useProgress();
  const showMoment = useMoment();
  const { hearts, items } = store.progress;
  const [session, dispatch] = useReducer(sessionReducer, null, () => {
    if (saved) return saved;
    const play = nextPlay(lesson, store.stepProgress(lesson), hard);
    const context = { ...stepContext({ course, sound, progress: store }), wrongOptions, way };
    return startSession(lesson, play, buildSteps(lesson, play, context), hearts, Date.now());
  });

  // Not the lesson's own list: a reminder has older lines too, and a long practice leaves some out.
  const [lines] = useState(() => [...new Set(session.queue.flatMap(({ step }) => itemsIn(step)))]);
  useEffect(() => sound.preload(lines), [sound, lines]);
  useEffect(() => dispatch({ type: 'hearts', hearts }), [hearts]);
  useEffect(() => onChange?.(session), [onChange, session]);

  const current = currentStep(session);
  /** Not known any more after a refresh. */
  const [answerId, setAnswerId] = useState<string | null>(null);
  const check = (verdict: Verdict, attempt: Attempt) => {
    const action = { type: 'check', verdict } as const;
    for (const { itemId, ok, repeat } of checkedAnswers(sessionReducer(session, action), (id) => id in items))
      setAnswerId(store.recordAnswer({ itemId, ok, repeat, attempt, lessonId: lesson.id }, lesson.kind));
    dispatch(action);
    // A card has said its answer already, so the next one comes right away.
    if (current?.step.type === 'card') dispatch({ type: 'continue', now: Date.now() });
  };
  const goldIsGone = spoiltGold(session) && !store.stepProgress(lesson).isGold;
  const goOn = () => {
    const next = () => dispatch({ type: 'continue', now: Date.now() });
    if (goldIsGone) showMoment({ kind: 'lost' }, next);
    // After the last answer the results come, which can start with a moment of their own.
    else if (firstFive(session) && session.index + 1 < session.queue.length)
      showMoment({ kind: 'five' }, next);
    else next();
  };

  return (
    <SpeechMemory>
      {current && (session.phase === 'answering' || session.phase === 'checked') ? (
        <LessonPlayer
          step={current.step}
          position={session.index}
          count={`${session.index + 1} of ${session.queue.length}`}
          repeat={current.repeat}
          repeatsMisses
          progress={progressShare(session)}
          hearts={lesson.kind === 'practice' ? null : session.hearts}
          run={session.run}
          verdict={session.verdict}
          answerId={answerId}
          goldIsGone={goldIsGone}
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
