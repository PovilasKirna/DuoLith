import type { AdminTopic, WrittenLine } from '@/api/admin';

/** Where a new line goes: to the end of a lesson, or of its Practice sentences. */
export type Place = { lesson: number; isPractice: boolean };

/** Each with its value for a list to choose from, such as `practice-2`. A talk can only be in Practice. */
export const placesIn = ({ lessons }: AdminTopic, kind?: WrittenLine['kind']) =>
  lessons
    .flatMap((_, at) => [
      { value: `lesson-${at + 1}`, name: `At the end of lesson ${at + 1}` },
      { value: `practice-${at + 1}`, name: `In Practice ${at + 1}` },
    ])
    .filter(({ value }) => kind !== 'talk' || readPlace(value).isPractice);

/** Where a line of this kind goes: the same place, or Practice after the same lesson. */
export const placeFor = (kind: WrittenLine['kind'], place: string) =>
  kind === 'talk' ? `practice-${readPlace(place).lesson}` : place;

export function readPlace(value: string): Place {
  const [part, lesson] = value.split('-');
  return { lesson: Number(lesson), isPractice: part === 'practice' };
}

export const nameOf = ({ lesson, isPractice }: Place) => `${isPractice ? 'Practice' : 'Lesson'} ${lesson}`;
