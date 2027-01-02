import type { AdminLine, AdminTopic } from '@/api/admin';
import { fold } from '@/engine/text';
import type { Snapshot } from './checkbook';
import { hasSilence } from './entries';

export const COURSE_FILTERS = {
  problems: 'Problems',
  silent: 'No sound',
  unchecked: 'To check',
  held: 'Not ready',
  changed: 'Changed',
};
export type CourseFilter = keyof typeof COURSE_FILTERS;

/** What the course page shows, as it stands in the address. Words and a filter look in every topic. */
export type CourseSearch = {
  topic?: string;
  show?: CourseFilter;
  /** Each has to begin a word of the line, in either language, or be in its id. */
  words?: string;
};

export function readCourseSearch({ topic, show, words }: Record<string, unknown>): CourseSearch {
  return {
    ...(typeof topic === 'string' && { topic }),
    ...(typeof show === 'string' && Object.hasOwn(COURSE_FILTERS, show) && { show: show as CourseFilter }),
    // An address with "words=7" gives a number.
    ...((typeof words === 'string' || typeof words === 'number') && words !== '' && { words: `${words}` }),
  };
}

/** The lines that fit, in the order of the path. */
export function findLines(lines: AdminLine[], { show, words }: CourseSearch, { stateOfLine }: Snapshot) {
  const typed = fold(words ?? '')
    .split(' ')
    .filter(Boolean);
  const isShown: Record<CourseFilter, (line: AdminLine) => boolean> = {
    problems: ({ problems }) => problems.length > 0,
    silent: (line) => hasSilence(line) && !line.isOut,
    unchecked: (line) => stateOfLine(line).isLeft && !line.isOut,
    held: ({ isHeld, isOut }) => isHeld && !isOut,
    changed: ({ change, isHeld }) => change !== 'none' || isHeld,
  };
  const hasWords = ({ id, lt, en }: AdminLine) => {
    if (words && id.includes(words.trim().toLowerCase())) return true;
    const own = fold(`${lt} ${en}`).split(' ');
    return typed.every((start) => own.some((word) => word.startsWith(start)));
  };
  return lines.filter((line) => (!show || isShown[show](line)) && hasWords(line));
}

export type Part = { name: string; lines: AdminLine[] };

/** The lessons of a topic, each with its Practice sentences after it, and then the lines that no lesson uses. */
export function partsOf(topic: AdminTopic, lines: AdminLine[]): Part[] {
  const byId = new Map(lines.map((line) => [line.id, line]));
  const linesOf = (ids: string[] = []) => ids.flatMap((id) => byId.get(id) ?? []);
  const used = new Set([...topic.lessons, ...topic.practice].flat());
  // A draft can have more of the one than of the other. That's a mistake, and someone has to see it to correct it.
  const steps = topic.lessons.length > topic.practice.length ? topic.lessons : topic.practice;
  const parts = steps.flatMap((_, place) => [
    { name: `Lesson ${place + 1}`, lines: linesOf(topic.lessons[place]) },
    { name: `Practice ${place + 1}`, lines: linesOf(topic.practice[place]) },
  ]);
  const spare = lines.filter(({ id, topicId }) => topicId === topic.id && !used.has(id));
  return [...parts, { name: 'In no lesson', lines: spare }].filter((part) => part.lines.length);
}
