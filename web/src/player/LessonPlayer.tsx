import { MotionConfig, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useCourse, useProgress, useSound } from '@/app/services';
import { Exercise } from '@/exercises/Exercise';
import { useLessonKeys } from '@/exercises/keys';
import { isListening, lineAfterAnswer, SpeechMemory, useSayOnce, useSpeech } from '@/exercises/speech';
import { cx } from '@/lib/cx';
import type { Step, Verdict } from '@/types';
import { Button } from '@/ui/Button';
import { AnswerFeedback, PausedFeedback } from './Feedback';
import { KeyHint } from './KeyHint';
import { StepLabel } from './StepLabel';
import { TopBar } from './TopBar';

/** The lesson player shows one step. What comes next is decided by whoever renders it. */
export type LessonPlayerProps = {
  step: Step;
  /** Counts every step shown, repeats included. A new number starts a fresh exercise, even for the same step. */
  position: number;
  /** The step was missed earlier in this lesson. */
  repeat: boolean;
  /** Share of the lesson that is done, 0 to 1. */
  progress: number;
  /** Null hides the hearts, as in practice. */
  hearts: number | null;
  /** Right answers in a row, counting the one just checked. */
  run: number;
  /** Null until the current answer has been checked. The player plays the right and wrong sounds itself. */
  verdict: Verdict | null;
  /** The learner can't listen now. The step is over without an answer, and the next is `onContinue`. */
  listeningPaused: boolean;
  onCheck: (verdict: Verdict) => void;
  onContinue: () => void;
  /** Called once the learner has confirmed. */
  onQuit: () => void;
  onPauseListening: () => void;
  /** Swap this tapHear step for typing the same line. */
  onTypeInstead: () => void;
};

export function LessonPlayer(props: LessonPlayerProps) {
  return (
    <MotionConfig reducedMotion="user">
      <SpeechMemory>
        <div className="flex h-dvh flex-col overflow-hidden bg-ground text-ink">
          <TopBar progress={props.progress} hearts={props.hearts} run={props.run} onQuit={props.onQuit} />
          <StepScreen key={props.position} {...props} />
        </div>
      </SpeechMemory>
    </MotionConfig>
  );
}

function StepScreen({
  step,
  position,
  repeat,
  verdict,
  listeningPaused,
  onCheck,
  onContinue,
  onPauseListening,
  onTypeInstead,
}: LessonPlayerProps) {
  const sound = useSound();
  const course = useCourse();
  const known = useProgress().progress.items;
  const [mark, setMark] = useState<(() => Verdict) | null>(null);
  // Decided when the step opens, because checking the answer records the word.
  const [isNew] = useState(
    () =>
      (step.type === 'picture' || step.type === 'word') &&
      course.item(step.itemId).kind === 'word' &&
      !known[step.itemId],
  );
  const listening = isListening(step, sound);
  const over = !!verdict || listeningPaused;
  const result = verdict?.ok;

  useEffect(() => () => sound.stop(), [sound]);
  useEffect(() => {
    if (listeningPaused) sound.stop();
  }, [sound, listeningPaused]);
  useEffect(() => {
    if (result !== undefined) sound.effect(result ? 'right' : 'wrong');
  }, [sound, result]);
  const speech = useSpeech();
  // After the right or wrong sound, not over it.
  useSayOnce(speech, verdict && lineAfterAnswer(step, verdict, sound), verdict?.ok ? 330 : 480);

  const check = () => {
    if (!mark || over) return;
    setMark(null);
    onCheck(mark());
  };
  useLessonKeys((event) => {
    if (event.key !== 'Enter') return;
    if (event.repeat) {
      event.preventDefault();
      return;
    }
    if (hasOwnUseForEnter(document.activeElement)) return;
    if (over) onContinue();
    else if (mark) check();
    else return;
    event.preventDefault();
  });

  const tone = listeningPaused ? 'paused' : !verdict ? 'open' : verdict.ok ? 'right' : 'wrong';
  return (
    <>
      <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="mx-auto flex min-h-full max-w-[65rem] flex-col gap-3 px-5 pt-3 md:justify-center md:gap-2.5 md:py-8">
          <StepLabel repeat={repeat} isNew={isNew} />
          <div inert={listeningPaused} className="flex flex-1 flex-col md:flex-none">
            <Exercise
              step={step}
              verdict={verdict}
              onReady={(next) => setMark(() => next)}
              onFinish={onCheck}
            />
          </div>
          {step.type === 'tapHear' && listening && !over && (
            <button
              type="button"
              onClick={onTypeInstead}
              className="min-h-11 self-center px-3 text-base font-semibold text-pick-text"
            >
              Type it instead
            </button>
          )}
        </div>
      </main>
      <footer className="relative max-h-[70dvh] shrink-0 overflow-hidden md:border-t-2 md:border-line">
        {over && (
          <motion.div
            aria-hidden="true"
            className={cx('absolute inset-0', barColour[tone])}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          />
        )}
        <div className="relative mx-auto flex max-h-[70dvh] max-w-[65rem] flex-col px-5 pt-3.5 pb-[max(1.625rem,env(safe-area-inset-bottom))] md:min-h-33.5 md:flex-row md:items-center md:justify-between md:gap-4 md:py-6">
          <div role="status" className="min-h-0 overflow-y-auto md:max-h-full">
            {listeningPaused && <PausedFeedback />}
            {verdict && !listeningPaused && (
              <AnswerFeedback step={step} verdict={verdict} praise={position} speech={speech} />
            )}
          </div>
          {over ? (
            <ContinueButton tone={tone} onClick={onContinue} />
          ) : (
            <>
              {listening && (
                <button
                  type="button"
                  onClick={onPauseListening}
                  className="mb-3.5 min-h-11.5 shrink-0 text-base font-semibold text-muted md:mb-0 md:px-2"
                >
                  Can’t listen now
                </button>
              )}
              {step.type === 'match' ? (
                <p className="grid min-h-13.5 place-items-center text-center text-[1.0625rem] text-muted md:mx-auto">
                  Tap a Lithuanian word, then its meaning.
                </p>
              ) : (
                <>
                  <KeyHint step={step} />
                  <Button disabled={!mark} onClick={check} className="shrink-0 md:w-auto md:min-w-45">
                    Check
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      </footer>
    </>
  );
}

const barColour = { open: '', right: 'bg-right', wrong: 'bg-wrong', paused: 'bg-sun' };
const buttonTone = { open: 'go', right: 'good', wrong: 'bad', paused: 'go' } as const;

function ContinueButton({ tone, onClick }: { tone: keyof typeof buttonTone; onClick: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  return (
    <Button
      ref={button}
      tone={buttonTone[tone]}
      onClick={onClick}
      className="shrink-0 md:w-auto md:min-w-45"
    >
      Continue
    </Button>
  );
}

/**
 * Enter presses a button that was reached with the keyboard. After a tap or click, focus is only left over on the
 * button, and on an option that is already picked there is nothing more to press, so there Enter checks the answer.
 */
function hasOwnUseForEnter(element: Element | null): boolean {
  return (
    element instanceof HTMLButtonElement &&
    element.matches(':focus-visible') &&
    element.getAttribute('aria-pressed') !== 'true'
  );
}
