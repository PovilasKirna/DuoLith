import { Link } from '@tanstack/react-router';
import { useId } from 'react';
import { useProgress } from '@/app/services';
import { count } from '@/layout/count';
import type { NodeState } from '@/layout/coursePath';
import type { Lesson, Topic } from '@/types';
import { Button } from '@/ui/Button';
import { PopoverContent } from '@/ui/Popover';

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
  return (
    <PopoverContent aria-labelledby={heading}>
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
        <div>
          <h3 id={heading} lang="lt" className="text-xl leading-tight font-bold">
            {topic.name}
          </h3>
          <p className="mt-1 text-muted">
            {lesson.kind === 'review' ? `Review of all ${lines} in this topic` : `${lesson.name} · ${lines}`}
          </p>
        </div>
        {advice[state] && <p>{advice[state]}</p>}
        {hearts === 0 && <p>You’re out of hearts. A short practice wins one back.</p>}
      </div>
      <Button asChild>
        {hearts > 0 ? (
          <Link to="/lesson/$lessonId" params={{ lessonId: lesson.id }}>
            {startText[state]}
          </Link>
        ) : (
          <Link to="/practice/$kind" params={{ kind: 'hearts' }}>
            Practise for a heart
          </Link>
        )}
      </Button>
    </PopoverContent>
  );
}
