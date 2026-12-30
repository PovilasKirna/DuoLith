import { Link, useLocation } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { useCourse, useProgress } from '@/app/services';
import { currentLesson, lessonsIn } from '@/layout/coursePath';
import { levelColour } from '@/layout/levelColour';
import { TopBar } from '@/layout/TopBar';
import { useIsWide } from '@/layout/useMedia';
import { useTitle } from '@/layout/useTitle';
import { cn } from '@/lib/cn';
import type { Level } from '@/types';
import { Button } from '@/ui/Button';
import { TopicSection } from './TopicSection';

/** The path through one level. */
export function LearnPage({ level }: { level: Level }) {
  const course = useCourse();
  const { isDone } = useProgress();
  const wide = useIsWide();
  const lessons = lessonsIn(course, level);
  const current = currentLesson(lessons, isDone);
  const currentTopic = level.topics.findIndex((topic) => topic.id === current?.topicId);
  const next = course.levels.find(({ number }) => number === level.number + 1);
  const path = useScrollToCurrent(level.number);
  useTitle(`Level ${level.number}`);

  return (
    <>
      {!wide && <TopBar level={level.number} />}
      <div
        ref={path}
        className={cn(
          levelColour(level.number),
          'mx-auto flex w-full max-w-[620px] flex-col gap-6 px-[20px] pt-[18px] pb-10 lg:max-w-none lg:gap-[30px] lg:px-0 lg:pt-7',
        )}
      >
        <h1 className="sr-only">
          Level {level.number}: {level.name}
        </h1>
        {level.topics.map((topic, i) => (
          <TopicSection
            key={topic.id}
            topic={topic}
            current={current}
            place={i === currentTopic ? 'now' : currentTopic >= 0 && i > currentTopic ? 'later' : 'earlier'}
          />
        ))}
        {!current && (
          <div className="flex flex-col items-center gap-4 text-center text-lg">
            <p>You’ve finished level {level.number}.</p>
            {next && (
              <Button asChild>
                <Link to="/learn/$level" params={{ level: next.number }}>
                  Go to level {next.number}
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>
    </>
  );
}

/** Opens the page at the current lesson, or at the topic named in the address when coming back from its notes. */
function useScrollToCurrent(level: number) {
  const path = useRef<HTMLDivElement>(null);
  const topicId = useLocation({ select: (location) => location.hash });
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new level is a new page
  useEffect(() => {
    const topic = topicId && document.getElementById(topicId);
    const lesson = path.current?.querySelector('[aria-current="step"]');
    scrollTo(0, 0);
    if (topic) topic.scrollIntoView({ block: 'start' });
    else if (lesson && lesson.getBoundingClientRect().bottom > innerHeight * 0.7)
      lesson.scrollIntoView({ block: 'center' });
  }, [level, topicId]);
  return path;
}
