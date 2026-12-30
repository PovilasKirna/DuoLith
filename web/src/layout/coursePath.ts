import type { Course, ProgressStore, StepProgress } from '@/app/services';
import type { Lesson, Level, Topic } from '@/types';

type ProgressOf = ProgressStore['stepProgress'];

/** Where a section is, compared with the one that someone is in. */
export type Place = 'earlier' | 'now' | 'next' | 'later';

export type StepState =
  | 'gold'
  | 'done'
  /** The next one to do, or the one they're in. There is one for each level until the level is finished. */
  | 'current'
  | 'open'
  /** The first step of the next section, which lets a learner skip ahead. */
  | 'jump'
  | 'locked';

export const lessonsIn = (level: Level): Lesson[] => level.topics.flatMap((topic) => topic.lessons);

const isStarted = ({ isDone, partsDone }: StepProgress) => isDone || partsDone > 0;

/** The furthest step that was started, or the one after it. So a learner who jumped ahead carries on from there. */
export function currentLesson(lessons: Lesson[], progressOf: ProgressOf): Lesson | null {
  const isDone = (lesson: Lesson) => progressOf(lesson).isDone;
  const last = lessons.findLastIndex((lesson) => isStarted(progressOf(lesson)));
  return (
    lessons.slice(Math.max(0, last)).find((lesson) => !isDone(lesson)) ??
    lessons.find((lesson) => !isDone(lesson)) ??
    null
  );
}

/** Everything up to the furthest started section stays open, also when the path goes back to one that was skipped. */
export function placeOf(topic: Topic, level: Level, progressOf: ProgressOf): Place {
  const current = currentLesson(lessonsIn(level), progressOf);
  if (!current) return 'earlier';
  if (topic.id === current.topicId) return 'now';
  const reached = level.topics.findLastIndex(
    ({ id, lessons }) => id === current.topicId || lessons.some((lesson) => isStarted(progressOf(lesson))),
  );
  const ahead = level.topics.findIndex(({ id }) => id === topic.id) - reached;
  if (ahead <= 0) return 'earlier';
  return ahead === 1 ? 'next' : 'later';
}

export function stepState(
  lesson: Lesson,
  progress: StepProgress,
  {
    current,
    place,
    isOpen,
    isFirst,
  }: { current: Lesson | null; place: Place; isOpen: boolean; isFirst: boolean },
): StepState {
  if (progress.isGold) return 'gold';
  if (progress.isDone) return 'done';
  if (lesson.id === current?.id) return 'current';
  if (place === 'next' && isFirst) return 'jump';
  return isOpen && (place === 'earlier' || place === 'now') ? 'open' : 'locked';
}

/**
 * The furthest level with a started step, or the one after it once that level is complete. Before the first lesson,
 * the level found on the first visit.
 */
export function homeLevel(
  course: Course,
  { stepProgress, progress }: Pick<ProgressStore, 'stepProgress' | 'progress'>,
): number {
  const reached = course.levels.findLast((level) =>
    lessonsIn(level).some((lesson) => isStarted(stepProgress(lesson))),
  );
  if (!reached) return progress.start?.level ?? 1;
  const complete = lessonsIn(reached).every((lesson) => stepProgress(lesson).isDone);
  const next = course.levels.find((level) => level.number === reached.number + 1);
  return complete && next ? next.number : reached.number;
}

/** The section before this one, also when that's in another level. */
export function topicBefore(course: Course, id: string): Topic | undefined {
  const topics = course.levels.flatMap((level) => level.topics);
  return topics[topics.findIndex((topic) => topic.id === id) - 1];
}

export function findTopic(course: Course, id: string | undefined): { topic: Topic; level: Level } | null {
  for (const level of course.levels)
    for (const topic of level.topics) if (topic.id === id) return { topic, level };
  return null;
}
