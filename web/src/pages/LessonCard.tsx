import { Link } from '@tanstack/react-router';
import { Popover } from 'radix-ui';
import { useId } from 'react';
import { useProgress } from '@/app/services';
import { count } from '@/layout/count';
import type { NodeState } from '@/layout/coursePath';
import type { Lesson, Topic } from '@/types';
import { buttonClass } from '@/ui/Button';

const startText: Record<NodeState, string> = {
  done: 'Practise again +5 XP',
  current: 'Start +10 XP',
  open: 'Start +10 XP',
  jump: 'Start +10 XP',
  locked: 'Jump here +10 XP',
};

const advice: Partial<Record<NodeState, string>> = {
  jump: 'Start here if you know the topics before it. They stay open, so you can always go back.',
  locked: 'Know the lessons before this one already? Jump here, and they count as done when you finish.',
};

type Props = { lesson: Lesson; topic: Topic; state: NodeState };

/** What a lesson is, and the button that starts it. */
export function LessonCard({ lesson, topic, state }: Props) {
  const heading = useId();
  const { hearts } = useProgress().progress;
  const lines = count(lesson.itemIds.length, 'line');
  const button = buttonClass('go', 'flex-none');
  return (
    <Popover.Portal>
      <Popover.Content
        aria-labelledby={heading}
        sideOffset={14}
        collisionPadding={12}
        className="z-20 flex max-h-(--radix-popover-content-available-height) w-[min(20rem,calc(100vw-24px))] flex-col gap-3 rounded-[20px] border-2 border-line bg-panel p-4 pb-5 text-ink shadow-xl outline-none"
      >
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
          <div>
            <h3 id={heading} lang="lt" className="text-xl leading-tight font-bold">
              {topic.name}
            </h3>
            <p className="mt-1 text-muted">
              {lesson.kind === 'review'
                ? `Review of all ${lines} in this topic`
                : `${lesson.name} · ${lines}`}
            </p>
          </div>
          {advice[state] && <p>{advice[state]}</p>}
          {hearts === 0 && <p>You’re out of hearts. A short practice wins one back.</p>}
        </div>
        {hearts > 0 ? (
          <Link to="/lesson/$lessonId" params={{ lessonId: lesson.id }} className={button}>
            {startText[state]}
          </Link>
        ) : (
          <Link to="/practice/$kind" params={{ kind: 'hearts' }} className={button}>
            Practise for a heart
          </Link>
        )}
      </Popover.Content>
    </Popover.Portal>
  );
}
