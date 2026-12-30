import { Link } from '@tanstack/react-router';
import { useCourse, useProgress } from '@/app/services';
import { nodeState } from '@/layout/coursePath';
import { cn } from '@/lib/cn';
import type { Lesson, Topic } from '@/types';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Stork } from '@/ui/Stork';
import { LessonNode } from './LessonNode';

/** How far each button sits from the middle. */
const zigzag = [
  '-translate-x-[20px]',
  'translate-x-[34px]',
  'translate-x-[58px]',
  'translate-x-[10px]',
  '-translate-x-[24px]',
];

type Props = {
  topic: Topic;
  current: Lesson | null;
  /** Where the topic is compared with the current one. */
  place: 'earlier' | 'now' | 'later';
};

export function TopicSection({ topic, current, place }: Props) {
  const { isDone, isOpen } = useProgress();
  const lessons = useCourse().lessonsOf(topic);
  const doneCount = lessons.filter((lesson) => isDone(lesson.id)).length;

  return (
    <section id={topic.id} aria-labelledby={`${topic.id}-name`} className="scroll-mt-24">
      <div className="flex items-center gap-[14px] rounded-3xl bg-(--level) px-[18px] py-4 text-white shadow-[0_6px_0_var(--level-edge)]">
        <div className="min-w-0 flex-1">
          <h2 id={`${topic.id}-name`} lang="lt" className="text-2xl leading-[1.15] font-bold wrap-break-word">
            {topic.name}
          </h2>
          <p className="mt-[3px]">{topic.translation}</p>
        </div>
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="size-12 bg-(--level-edge) text-white outline-white"
        >
          <Link
            to="/topic/$topicId"
            params={{ topicId: topic.id }}
            aria-label={`Topic notes: ${topic.translation}`}
          >
            <Icon name="book" size={26} weight={2.2} />
          </Link>
        </Button>
      </div>
      <ol className="flex flex-col items-center gap-[18px] pt-5 lg:gap-5 lg:pt-6">
        {lessons.map((lesson, i) => {
          const state = nodeState(lesson, {
            current,
            isDone: isDone(lesson.id),
            isOpen: isOpen(lesson, topic),
            startsLaterTopic: place === 'later' && i === 0,
          });
          return (
            <li key={lesson.id} className="relative flex w-full justify-center">
              {place === 'now' && i === 1 && (
                <div
                  className={cn(
                    'pointer-events-none absolute left-0 w-[92px] min-[360px]:left-1.5 min-[360px]:w-[122px] xl:left-[4%] xl:w-[170px] [&>svg]:h-auto [&>svg]:w-full',
                    state === 'current' ? 'top-[60px] xl:top-4' : 'top-2 xl:-top-6',
                  )}
                >
                  <Stork />
                </div>
              )}
              <div className={zigzag[i % zigzag.length]}>
                <LessonNode
                  lesson={lesson}
                  topic={topic}
                  state={state}
                  topicShare={doneCount / lessons.length}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
