import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useCourse, useProgress } from '@/app/services';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/ui/DropdownMenu';
import { lessonsIn } from './coursePath';
import { levelColour } from './levelColour';

/** All levels with their names and progress. */
export function LevelMenu({ level: shown, trigger }: { level: number; trigger: ReactElement }) {
  const course = useCourse();
  const { isDone } = useProgress();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent>
        {course.levels.map((level) => {
          const lessons = lessonsIn(course, level);
          const done = lessons.filter((lesson) => isDone(lesson.id)).length;
          return (
            <DropdownMenuItem key={level.number} asChild>
              <Link
                to="/learn/$level"
                params={{ level: level.number }}
                aria-current={level.number === shown ? 'page' : undefined}
                className={levelColour(level.number)}
              >
                <span className="grid size-11 flex-none place-items-center rounded-xl bg-(--level) text-lg font-bold text-white">
                  <span className="sr-only">Level</span> {level.number}
                </span>
                <span className="min-w-0 flex-1 leading-snug">
                  <span className="block font-semibold">{level.name}</span>
                  <span className="block text-sm text-muted">
                    {done} of {lessons.length} lessons
                  </span>
                </span>
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
