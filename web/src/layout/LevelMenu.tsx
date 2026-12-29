import { Link } from '@tanstack/react-router';
import { DropdownMenu } from 'radix-ui';
import type { ReactElement } from 'react';
import { useCourse, useProgress } from '@/app/services';
import { cx } from '@/lib/cx';
import { lessonsIn } from './coursePath';
import { levelColour } from './levelColour';

/** All levels with their names and progress. */
export function LevelMenu({ level: shown, trigger }: { level: number; trigger: ReactElement }) {
  const course = useCourse();
  const { isDone } = useProgress();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <div>
          {/* Shows that the page behind waits until the menu is closed. */}
          <div aria-hidden="true" className="fixed inset-0 z-10 bg-black/50" />
          <DropdownMenu.Content
            align="start"
            sideOffset={8}
            collisionPadding={12}
            className="z-20 max-h-(--radix-dropdown-menu-content-available-height) w-[min(24rem,calc(100vw-24px))] overflow-y-auto rounded-[20px] border-2 border-line bg-panel p-2 text-ink shadow-xl"
          >
            {course.levels.map((level) => {
              const lessons = lessonsIn(course, level);
              const done = lessons.filter((lesson) => isDone(lesson.id)).length;
              const isShown = level.number === shown;
              return (
                <DropdownMenu.Item key={level.number} asChild>
                  <Link
                    to="/learn/$level"
                    params={{ level: level.number }}
                    aria-current={isShown ? 'page' : undefined}
                    className={cx(
                      levelColour(level.number),
                      'flex items-center gap-3 rounded-[14px] p-2.5 outline-offset-[-3px] data-highlighted:bg-soft',
                      isShown && 'bg-sun data-highlighted:bg-sun',
                    )}
                  >
                    <span className="grid size-11 flex-none place-items-center rounded-xl bg-(--level) text-lg font-bold text-white">
                      <span className="sr-only">Level</span> {level.number}
                    </span>
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="block font-semibold">{level.name}</span>
                      <span className="block text-[0.9375rem] text-muted">
                        {done} of {lessons.length} lessons
                      </span>
                    </span>
                  </Link>
                </DropdownMenu.Item>
              );
            })}
          </DropdownMenu.Content>
        </div>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
