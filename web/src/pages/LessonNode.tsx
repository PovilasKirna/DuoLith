import { Popover } from 'radix-ui';
import { useRef } from 'react';
import type { NodeState } from '@/layout/coursePath';
import { cx } from '@/lib/cx';
import type { Lesson, Topic } from '@/types';
import { Icon, type IconName } from '@/ui/Icon';
import { LessonCard } from './LessonCard';

const looks: Record<NodeState, string> = {
  done: 'bg-amber text-on-amber [--node-edge:var(--color-amber-edge)]',
  current: 'bg-amber text-on-amber [--node-edge:var(--color-amber-edge)]',
  open: 'bg-amber text-on-amber [--node-edge:var(--color-amber-edge)]',
  jump: 'bg-(--level) text-white [--node-edge:var(--level-edge)]',
  locked: 'bg-used text-muted [--node-edge:var(--color-edge)]',
};

type Props = {
  lesson: Lesson;
  topic: Topic;
  state: NodeState;
  /** How much of the topic is done, from 0 to 1. */
  topicShare: number;
};

/** A round lesson button on the path. Pressing it opens a card about the lesson. */
export function LessonNode({ lesson, topic, state, topicShare }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <Popover.Root onOpenChange={(open) => open && trigger.current && makeRoom(trigger.current)}>
      <Popover.Trigger
        ref={trigger}
        aria-label={label(lesson, topic, state)}
        aria-current={state === 'current' ? 'step' : undefined}
        className="group flex flex-col items-center gap-2 scroll-mt-20 rounded-[40px]"
      >
        {state === 'current' && <Tag className="text-ink">Start</Tag>}
        {state === 'jump' && <Tag className="text-(--level-ink)">Jump here?</Tag>}
        <span className={cx('relative', state === 'current' && 'px-3.5 pt-3.5 pb-[21px]')}>
          {state === 'current' && <Ring share={topicShare} />}
          <span
            className={cx(
              'relative grid h-[72px] w-20 place-items-center rounded-[50%] shadow-[0_8px_0_var(--node-edge)] transition-[translate,box-shadow] duration-75 group-active:translate-y-2 group-active:shadow-none',
              looks[state],
            )}
          >
            <Icon name={icon(lesson, state)} size={36} weight={state === 'done' ? 3.4 : 2.6} />
          </span>
        </span>
      </Popover.Trigger>
      <LessonCard lesson={lesson} topic={topic} state={state} />
    </Popover.Root>
  );
}

/** On a small screen the card may fit neither above nor below, so the button moves to the top. */
function makeRoom(button: HTMLElement) {
  const { top, bottom } = button.getBoundingClientRect();
  if (Math.max(top, innerHeight - bottom) < 290) button.scrollIntoView({ block: 'start' });
}

function label(lesson: Lesson, topic: Topic, state: NodeState) {
  const name = `${topic.translation}, ${lesson.name.toLowerCase()}`;
  if (state === 'current') return `Start: ${name}`;
  if (state === 'jump') return `Jump here? ${name}`;
  return state === 'open' ? name : `${name}, ${state}`;
}

function icon(lesson: Lesson, state: NodeState): IconName {
  if (state === 'done') return 'check';
  if (state === 'jump') return 'forward';
  if (lesson.kind === 'review') return 'book';
  return state === 'locked' ? 'lock' : 'star';
}

function Tag({ className, children }: { className: string; children: string }) {
  return (
    <span
      className={cx(
        'rounded-[13px] border-2 border-line bg-panel px-4 py-2 leading-tight font-bold',
        className,
      )}
    >
      {children}
    </span>
  );
}

function Ring({ share }: { share: number }) {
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
      <circle cx="54" cy="54" r="49" className="stroke-amber/40" />
      {share > 0 && (
        <circle
          cx="54"
          cy="54"
          r="49"
          pathLength="1"
          strokeDasharray={`${share} 1`}
          transform="rotate(-90 54 54)"
          className="stroke-amber-edge"
        />
      )}
    </svg>
  );
}
