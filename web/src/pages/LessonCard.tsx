import { Link, useRouter } from '@tanstack/react-router';
import { type MouseEvent, type ReactNode, useId } from 'react';
import { type StepProgress, useCourse, useProgress } from '@/app/services';
import { nextPlay } from '@/engine/plan';
import { type StepState, topicBefore } from '@/layout/coursePath';
import { kindName } from '@/layout/stepKind';
import { useMoment } from '@/moments/useMoment';
import type { Lesson, Topic } from '@/types';
import { Button, Buttons } from '@/ui/Button';
import { PopoverContent } from '@/ui/Popover';
import { ScrollArea } from '@/ui/ScrollArea';

type Props = {
  lesson: Lesson;
  topic: Topic;
  state: StepState;
  progress: StepProgress;
  /** For a locked step: what has to be done before it. */
  comesFirst: ReactNode;
};

/** What a step is, and the buttons that start it. */
export function LessonCard({ lesson, topic, state, progress, comesFirst }: Props) {
  const heading = useId();
  const { hearts } = useProgress().progress;
  const isLocked = state === 'locked';
  return (
    <PopoverContent aria-labelledby={heading}>
      <ScrollArea>
        <div className="flex flex-col gap-3">
          <div>
            <h3 id={heading} lang="lt" className="text-xl leading-tight font-bold">
              {topic.name}
            </h3>
            <p className="mt-1 text-muted">
              {[kindName[lesson.kind], howFar(state, progress)].filter(Boolean).join(' · ')}
            </p>
          </div>
          <p>{isLocked ? comesFirst : <Advice lesson={lesson} state={state} progress={progress} />}</p>
          {!isLocked && hearts === 0 && <p>You’re out of hearts. A short practice wins one back.</p>}
        </div>
      </ScrollArea>
      {!isLocked && (
        <Buttons>
          {hearts > 0 ? (
            <StartButtons lesson={lesson} progress={progress} />
          ) : (
            <Button asChild variant="secondary">
              <Link to="/practice/$kind" params={{ kind: 'hearts' }}>
                Practise for a heart
              </Link>
            </Button>
          )}
        </Buttons>
      )}
    </PopoverContent>
  );
}

function howFar(state: StepState, { partsDone, parts, isDone, isGold }: StepProgress) {
  if (isGold) return 'gold';
  if (isDone) return 'done';
  if (state === 'locked') return 'not open yet';
  return parts > 1 ? `lesson ${partsDone + 1} of ${parts}` : null;
}

function Advice({ lesson, state, progress }: Pick<Props, 'lesson' | 'state' | 'progress'>) {
  const isTest = lesson.kind === 'review';
  if (state === 'jump')
    return 'Start here if you know the sections before it. They stay open, so you can always go back.';
  if (progress.isGold)
    return `You finished the ${isTest ? 'test' : 'hard lesson'} without a mistake. It stays gold.`;
  if (isTest)
    return 'Everything in this section, in one longer lesson without help. No mistakes, and it turns gold.';
  if (progress.isDone)
    return (
      <>
        <About lesson={lesson} /> Finish the hard lesson without a mistake to turn it gold.
      </>
    );
  if (canWinGold(lesson, progress))
    return 'Want gold? The hard one is longer and gives fewer hints. One mistake, and the step is done but stays green.';
  return <About lesson={lesson} />;
}

function About({ lesson }: { lesson: Lesson }) {
  const before = topicBefore(useCourse(), lesson.topicId ?? '');
  if (lesson.kind === 'reminder')
    return (
      <>
        What you learnt in <span lang="lt">{before?.name}</span>, so that it stays.
      </>
    );
  return lesson.kind === 'new' ? 'New words and sentences.' : 'What you’ve just learnt, used in other ways.';
}

const canWinGold = (lesson: Lesson, progress: StepProgress) =>
  !progress.isGold && !!nextPlay(lesson, progress, true)?.isHard;

/** Gold is only for gold: its button is the main one, and without gold to win there's only the plain one. */
function StartButtons({ lesson, progress }: Pick<Props, 'lesson' | 'progress'>) {
  const { isDone, isGold } = progress;
  const isTest = lesson.kind === 'review';
  const forGold = isDone ? 'Go for gold' : isTest ? 'Take the test' : 'Hard, for gold';
  const params = { lessonId: lesson.id };
  const startHard = useHardStart(params);
  return (
    <>
      {(isGold || !isTest) && (
        <Button asChild variant="secondary">
          <Link to="/lesson/$lessonId" params={params}>
            {isDone ? 'Practise again +5 XP' : 'Start +10 XP'}
          </Link>
        </Button>
      )}
      {canWinGold(lesson, progress) && (
        <Button asChild>
          <Link to="/lesson/$lessonId" params={params} search={{ hard: true }} onClick={startHard}>
            {forGold} +20 XP
          </Link>
        </Button>
      )}
    </>
  );
}

/** Loads the hard lesson behind its moment. A click that opens a new tab stays with the browser. */
function useHardStart(params: { lessonId: string }) {
  const router = useRouter();
  const showMoment = useMoment();
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const lesson = { to: '/lesson/$lessonId', params, search: { hard: true } } as const;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    void router.preloadRoute(lesson);
    showMoment({ kind: 'hard', from: { x: left + width / 2, y: top + height / 2 } }, () =>
      router.navigate(lesson),
    );
  };
}
