import { type ReactNode, useRef } from 'react';
import type { StepProgress } from '@/app/services';
import type { StepState } from '@/layout/coursePath';
import { scrollersAround } from '@/layout/scroller';
import { kindIcon, kindName } from '@/layout/stepKind';
import { cn } from '@/lib/cn';
import type { Lesson, Topic } from '@/types';
import { Icon, type IconName } from '@/ui/Icon';
import { Popover, PopoverTrigger } from '@/ui/Popover';
import { LessonCard } from './LessonCard';

const green = 'bg-meadow text-white [--node-edge:var(--color-meadow-edge)]';
const looks: Record<StepState, string> = {
  gold: 'bg-amber text-on-amber [--node-edge:var(--color-amber-edge)]',
  done: green,
  current: green,
  open: green,
  jump: 'bg-(--level) text-white [--node-edge:var(--level-edge)]',
  locked: 'bg-used text-muted [--node-edge:var(--color-edge)]',
};

type Props = {
  lesson: Lesson;
  topic: Topic;
  state: StepState;
  progress: StepProgress;
  /** For a locked step: what has to be done before it. */
  comesFirst: ReactNode;
};

/** A step on the path. Pressing it opens a card about it. */
export function LessonNode({ lesson, topic, state, progress, comesFirst }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const hasRing = state === 'current' || state === 'open';
  return (
    <Popover onOpenChange={(open) => open && trigger.current && makeRoom(trigger.current)}>
      <PopoverTrigger
        ref={trigger}
        aria-label={label(lesson, topic, state, progress)}
        aria-current={state === 'current' ? 'step' : undefined}
        className="group flex scroll-mt-20 flex-col items-center gap-2 rounded-[40px]"
      >
        {state === 'current' && <Tag className="text-ink">Start</Tag>}
        {state === 'jump' && <Tag className="text-(--level-ink)">Jump here?</Tag>}
        <span className={cn('relative', hasRing && 'px-3.5 pt-3.5 pb-[21px]')}>
          {hasRing && <Ring {...progress} />}
          <span
            className={cn(
              'relative grid h-[72px] w-20 place-items-center rounded-[50%] shadow-[0_8px_0_var(--node-edge)] transition-[translate,box-shadow] duration-75 group-active:translate-y-2 group-active:shadow-none',
              looks[state],
            )}
          >
            <Icon name={icon(lesson, state)} size={36} weight={2.8} />
          </span>
        </span>
      </PopoverTrigger>
      <LessonCard lesson={lesson} topic={topic} state={state} progress={progress} comesFirst={comesFirst} />
    </Popover>
  );
}

/** What the highest card needs on the smallest phone. */
const CARD_HEIGHT = 420;

/** Moves the path up when the card doesn't fit under the button, but never the button under the bar at the top. */
function makeRoom(button: HTMLElement) {
  const { top, bottom } = button.getBoundingClientRect();
  const missing = CARD_HEIGHT - (innerHeight - bottom);
  const room = top - (Number.parseFloat(getComputedStyle(button).scrollMarginTop) || 0);
  if (missing <= 0 || room <= 0) return;
  for (const scroller of scrollersAround(button)) scroller.scrollBy(0, Math.min(missing, room));
}

function label({ kind }: Lesson, topic: Topic, state: StepState, { partsDone, parts }: StepProgress) {
  const name = `${topic.translation}, ${kindName[kind].toLowerCase()}`;
  if (state === 'gold' || state === 'done' || state === 'locked') return `${name}, ${state}`;
  if (state === 'jump') return `Jump here? ${name}`;
  const next = parts > 1 ? `${name}, lesson ${partsDone + 1} of ${parts}` : name;
  return state === 'current' ? `Start: ${next}` : next;
}

function icon({ kind }: Lesson, state: StepState): IconName {
  if (state === 'done') return 'check';
  return state === 'jump' ? 'forward' : kindIcon[kind];
}

/** Gone while the card is open, which says the same. */
function Tag({ className, children }: { className: string; children: string }) {
  return (
    <span
      className={cn(
        'rounded-xl border-2 border-line bg-panel px-4 py-2 leading-tight font-bold group-data-[state=open]:invisible',
        className,
      )}
    >
      {children}
    </span>
  );
}

const RADIUS = 49;
const LENGTH = 2 * Math.PI * RADIUS;
/** Between two parts, along the circle. Their round ends reach into it. */
const GAP = 17;

/** One part for each lesson, with the finished ones filled. A single lesson is a whole circle. */
function Ring({ partsDone, parts }: StepProgress) {
  const gap = parts > 1 ? GAP : 0;
  return (
    <svg
      aria-hidden="true"
      width="108"
      height="108"
      viewBox="0 0 108 108"
      fill="none"
      strokeWidth="8"
      strokeLinecap="round"
      className="absolute top-0 left-0"
    >
      {Array.from({ length: parts }, (_, part) => (
        <circle
          // biome-ignore lint/suspicious/noArrayIndexKey: the parts are only told apart by their place
          key={part}
          cx="54"
          cy="54"
          r={RADIUS}
          strokeDasharray={gap ? `${LENGTH / parts - gap} ${LENGTH}` : undefined}
          transform={`rotate(${360 * (part / parts + gap / 2 / LENGTH) - 90} 54 54)`}
          className={
            part < partsDone
              ? 'stroke-meadow dark:stroke-meadow-shine'
              : 'stroke-meadow/27 dark:stroke-meadow-shine/27'
          }
        />
      ))}
    </svg>
  );
}
