import type { Course, ProgressStore } from '@/app/services';
import type { Lesson, Level, Topic } from '@/types';

type IsDone = (lessonId: string) => boolean;

export type NodeState =
  | 'done'
  /** The next one to do. There is one for each level until the level is finished. */
  | 'current'
  | 'open'
  /** The first lesson of a topic further on, which lets a learner skip ahead. */
  | 'jump'
  | 'locked';

export const lessonsIn = (course: Course, level: Level): Lesson[] =>
  level.topics.flatMap((topic) => course.lessonsOf(topic));

/** The lesson after the last finished one, so that a learner who jumped ahead carries on from there. */
export function currentLesson(lessons: Lesson[], isDone: IsDone): Lesson | null {
  const last = lessons.findLastIndex((lesson) => isDone(lesson.id));
  return lessons[last + 1] ?? lessons.find((lesson) => !isDone(lesson.id)) ?? null;
}

export function nodeState(
  lesson: Lesson,
  place: { current: Lesson | null; isOpen: boolean; isDone: boolean; startsLaterTopic: boolean },
): NodeState {
  if (place.isDone) return 'done';
  if (lesson.id === place.current?.id) return 'current';
  if (!place.isOpen) return 'locked';
  return place.startsLaterTopic ? 'jump' : 'open';
}

/**
 * The furthest level with a finished lesson, or the one after it once that level is complete. Before the first lesson,
 * the level found on the first visit.
 */
export function homeLevel(
  course: Course,
  { isDone, progress }: Pick<ProgressStore, 'isDone' | 'progress'>,
): number {
  const reached = course.levels.findLast((level) =>
    lessonsIn(course, level).some((lesson) => isDone(lesson.id)),
  );
  if (!reached) return progress.start?.level ?? 1;
  const complete = lessonsIn(course, reached).every((lesson) => isDone(lesson.id));
  const next = course.levels.find((level) => level.number === reached.number + 1);
  return complete && next ? next.number : reached.number;
}

export function findTopic(course: Course, id: string | undefined): { topic: Topic; level: Level } | null {
  for (const level of course.levels)
    for (const topic of level.topics) if (topic.id === id) return { topic, level };
  return null;
}
