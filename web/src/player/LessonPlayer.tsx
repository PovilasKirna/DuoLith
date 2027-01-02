import { MotionConfig, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useCourse, useProgress, useSound } from '@/app/services';
import { attemptOf } from '@/engine/attempt';
import { Exercise, type ExerciseType } from '@/exercises/Exercise';
import { hasOwnUseForEnter, useLessonKeys } from '@/exercises/keys';
import { isListening, lineAfterAnswer, useSayOnce, useSpeech } from '@/exercises/speech';
import { useAboveKeyboard } from '@/layout/useKeyboard';
import { cn } from '@/lib/cn';
import type { Attempt, Reply, Step, StepOf, Verdict } from '@/types';
import { Button } from '@/ui/Button';
import { ScrollArea } from '@/ui/ScrollArea';
import { CardScreen } from './CardScreen';
import { AnswerFeedback, PausedFeedback } from './Feedback';
import { KeyHint } from './KeyHint';
import { canReport, ReportDialog } from './ReportDialog';
import { StepLabel } from './StepLabel';
import { TopBar } from './TopBar';

/** The lesson player shows one step. What comes next is decided by whoever renders it. */
export type LessonPlayerProps = {
  step: Step;
  /** Counts every step shown, repeats included. A new number starts a fresh exercise, even for the same step. */
  position: number;
  /** The same for people, such as "2 of 12". */
  count?: string;
  /** The step was missed earlier in this lesson. */
  repeat: boolean;
  /** Missed steps are asked again at the end, and the learner is told so. */
  repeatsMisses: boolean;
  /** Share of the lesson that is done, 0 to 1. */
  progress: number;
  /** Null hides the hearts, as in practice. */
  hearts: number | null;
  /** Right answers in a row, counting the one just checked. */
  run: number;
  /** Null until the current answer has been checked. The player plays the right and wrong sounds itself. */
  verdict: Verdict | null;
  /** The answer just checked, as the server knows it. With null too, people can report the line. Not without it. */
  answerId?: string | null;
  /** The answer just checked was the first mistake of a lesson for gold. */
  goldIsGone?: boolean;
  onCheck: (verdict: Verdict, attempt: Attempt) => void;
  onContinue: () => void;
  /** Called once the learner has confirmed. */
  onQuit: () => void;
  /** The learner can't listen now. Change `step` to one without listening; it's shown after a short message. */
  onPauseListening: () => void;
};

/** With less room above the keyboard, as on a phone on its side, the bars scroll with the exercise. */
const LOW = 230;

/** Another step in place of the given one, chosen by the learner. It ends when `position` moves on. */
type Detour = { position: number; step: Step | null; paused: boolean; screen: number };

export function LessonPlayer(props: LessonPlayerProps) {
  const { position } = props;
  const [detour, setDetour] = useState<Detour | null>(null);
  const here = detour?.position === position ? detour : null;
  const step = here?.step ?? props.step;
  const screen = here?.screen ?? 0;
  const above = useAboveKeyboard();

  const pauseListening = () => {
    // The question stays behind the message until the learner goes on.
    setDetour({ position, step, paused: true, screen });
    props.onPauseListening();
  };
  const goOn = () => {
    if (here?.paused) setDetour({ position, step: null, paused: false, screen: screen + 1 });
    else props.onContinue();
  };
  const typeInstead = () => {
    if (step.type !== 'tapHear') return;
    const typing: Step = { type: 'typing', itemId: step.itemId, heard: true };
    setDetour({ position, step: typing, paused: false, screen: screen + 1 });
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-keyboard={above ? (above.height < LOW ? 'low' : 'open') : undefined}
        // Follows what the phone shows, so that the question isn't pushed out of view.
        style={above ?? undefined}
        className={cn(
          'flex flex-col overflow-hidden bg-ground text-ink data-[keyboard=low]:overflow-y-auto',
          above ? 'fixed inset-x-0' : 'h-dvh',
        )}
      >
        <TopBar
          progress={props.progress}
          hearts={props.hearts}
          run={props.run}
          count={step.type === 'card' ? props.count : undefined}
          onQuit={props.onQuit}
        />
        {step.type === 'card' ? (
          <CardScreen
            key={position}
            itemId={step.itemId}
            onAnswer={(ok) => props.onCheck({ ok }, attemptOf(step, null))}
          />
        ) : (
          <StepScreen
            key={`${position}.${screen}`}
            step={step}
            praise={position}
            repeat={props.repeat}
            repeatsMisses={props.repeatsMisses}
            verdict={props.verdict}
            answerId={props.answerId}
            goldIsGone={props.goldIsGone}
            paused={!!here?.paused}
            heightAboveKeyboard={above?.height}
            onCheck={props.onCheck}
            onContinue={goOn}
            onPauseListening={pauseListening}
            onTypeInstead={typeInstead}
          />
        )}
      </div>
    </MotionConfig>
  );
}

type StepScreenProps = Pick<
  LessonPlayerProps,
  'repeat' | 'repeatsMisses' | 'verdict' | 'answerId' | 'goldIsGone' | 'onCheck' | 'onContinue'
> & {
  step: StepOf<ExerciseType>;
  praise: number;
  /** Shows that listening is off instead of taking an answer. */
  paused: boolean;
  /** Only while a phone's keyboard is open. */
  heightAboveKeyboard?: number;
  onPauseListening: () => void;
  onTypeInstead: () => void;
};

function StepScreen({
  step,
  praise,
  repeat,
  repeatsMisses,
  verdict,
  answerId,
  goldIsGone,
  paused,
  heightAboveKeyboard,
  onCheck,
  onContinue,
  onPauseListening,
  onTypeInstead,
}: StepScreenProps) {
  const main = useRef<HTMLElement>(null);
  const sound = useSound();
  const course = useCourse();
  const known = useProgress().progress.items;
  const [reply, setReply] = useState<Reply | null>(null);
  // Decided when the step opens, because checking the answer records the word.
  const [isNew] = useState(
    () =>
      (step.type === 'picture' || step.type === 'word') &&
      course.item(step.itemId).kind === 'word' &&
      !known[step.itemId],
  );
  const listening = isListening(step);
  const over = !!verdict || paused;
  const result = verdict?.ok;

  useEffect(() => () => sound.stop(), [sound]);
  useEffect(() => {
    if (paused) sound.stop();
  }, [sound, paused]);
  useEffect(() => {
    if (result !== undefined) sound.effect(result ? 'right' : 'wrong');
  }, [sound, result]);
  // Where not everything fits, the field and the letters stay in view. A keyboard can also grow, by a bar with suggestions.
  useLayoutEffect(() => {
    const exercise = main.current;
    const lesson = exercise?.parentElement;
    if (!heightAboveKeyboard || !exercise || !lesson) return;
    exercise.scrollTop = exercise.scrollHeight;
    lesson.scrollTop = exercise.offsetTop + exercise.offsetHeight - lesson.clientHeight;
  }, [heightAboveKeyboard]);
  const speech = useSpeech();
  // After the right or wrong sound, not over it.
  useSayOnce(speech, verdict && lineAfterAnswer(step, verdict), verdict?.ok ? 330 : 480);

  const check = () => {
    if (!reply || over) return;
    setReply(null);
    onCheck(reply.mark(), attemptOf(step, reply.given));
  };
  useLessonKeys((event) => {
    if (event.key !== 'Enter') return;
    if (event.repeat) {
      event.preventDefault();
      return;
    }
    if (hasOwnUseForEnter(document.activeElement)) return;
    if (over) onContinue();
    else if (reply) check();
    else return;
    event.preventDefault();
  });

  const tone = paused ? 'paused' : !verdict ? 'open' : verdict.ok ? 'right' : 'wrong';
  return (
    <>
      <main
        ref={main}
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden in-data-[keyboard=low]:flex-none in-data-[keyboard=low]:overflow-visible"
      >
        <div className="mx-auto flex min-h-full max-w-[65rem] flex-col gap-3 px-[20px] pt-3 short:gap-1.5 short:pt-1.5 md:justify-center md:gap-2.5 md:py-8 keyboard:gap-1 keyboard:py-0">
          <StepLabel repeat={repeat} isNew={isNew} />
          <div inert={paused} className="flex flex-1 flex-col md:flex-none">
            <Exercise
              step={step}
              verdict={verdict}
              onReady={setReply}
              onFinish={(verdict) => onCheck(verdict, attemptOf(step, null))}
            />
          </div>
        </div>
      </main>
      <footer className="relative max-h-[70dvh] shrink-0 overflow-hidden md:border-t-2 md:border-line">
        {over && (
          <motion.div
            aria-hidden="true"
            className={cn('absolute inset-0', barColour[tone])}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          />
        )}
        <div className="relative mx-auto flex max-h-[70dvh] max-w-[65rem] flex-col px-[20px] pt-[14px] pb-[max(26px,env(safe-area-inset-bottom))] short:pt-2 short:pb-[max(16px,env(safe-area-inset-bottom))] md:min-h-33.5 md:flex-row md:items-center md:justify-between md:gap-4 md:py-6 keyboard:min-h-0 keyboard:pt-2 keyboard:pb-2">
          <ScrollArea role="status" className="md:max-h-full">
            {paused && <PausedFeedback />}
            {verdict && !paused && (
              <AnswerFeedback
                step={step}
                verdict={verdict}
                comesBack={repeatsMisses && !verdict.ok}
                goldIsGone={goldIsGone}
                praise={praise}
                speech={speech}
              />
            )}
          </ScrollArea>
          {verdict && !paused && answerId !== undefined && step.type !== 'match' && canReport() && (
            <ReportDialog
              itemId={step.itemId}
              exercise={attemptOf(step, null).exercise}
              verdict={verdict}
              answerId={answerId}
            />
          )}
          {over ? (
            <ContinueButton tone={tone} onClick={onContinue} />
          ) : (
            <>
              {listening && (
                <div className="mb-3.5 flex shrink-0 justify-center gap-x-4 short:mb-1 md:mb-0 keyboard:hidden">
                  <Button variant="ghost" size="sm" onClick={onPauseListening}>
                    Can’t listen now
                  </Button>
                  {step.type === 'tapHear' && (
                    <Button variant="link" size="sm" onClick={onTypeInstead}>
                      Type it instead
                    </Button>
                  )}
                </div>
              )}
              {step.type === 'match' ? (
                <p className="grid min-h-13.5 place-items-center text-center text-base text-muted md:mx-auto">
                  Tap a Lithuanian word, then its meaning.
                </p>
              ) : (
                <>
                  <KeyHint step={step} />
                  <Button size="fit" disabled={!reply} onClick={check}>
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
const buttonVariant = {
  open: 'default',
  right: 'success',
  wrong: 'destructive',
  paused: 'default',
} as const;

function ContinueButton({ tone, onClick }: { tone: keyof typeof buttonVariant; onClick: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  return (
    <Button ref={button} variant={buttonVariant[tone]} size="fit" onClick={onClick}>
      Continue
    </Button>
  );
}
