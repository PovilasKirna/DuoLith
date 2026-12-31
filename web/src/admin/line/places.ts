import type { AdminTopic } from '@/api/admin';

/** Where a new line goes: to the end of a lesson, or of its Practice sentences. */
export type Place = { lesson: number; isPractice: boolean };

/** Each with its value for a list to choose from, such as `practice-2`. */
export const placesIn = ({ lessons }: AdminTopic) =>
  lessons.flatMap((_, at) => [
    { value: `lesson-${at + 1}`, name: `At the end of lesson ${at + 1}` },
    { value: `practice-${at + 1}`, name: `In Practice ${at + 1}` },
  ]);

export function readPlace(value: string): Place {
  const [part, lesson] = value.split('-');
  return { lesson: Number(lesson), isPractice: part === 'practice' };
}

export const nameOf = ({ lesson, isPractice }: Place) => `${isPractice ? 'Practice' : 'Lesson'} ${lesson}`;
