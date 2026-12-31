import type { AdminLine, AdminTopic } from '@/api/admin';
import { fold } from '@/engine/text';
import type { Snapshot } from './checkbook';

const SHOWN = ['left', 'text', 'sound', 'silent', 'all'] as const;
export type Shown = (typeof SHOWN)[number];

export const SHOWN_NAMES: Record<Shown, string> = {
  left: 'Not checked yet',
  text: 'Text wrong',
  sound: 'Sounds wrong',
  silent: 'Without sound',
  all: 'All of them',
};

/** Which lines, as it stands in the address. The list and listening use the same, so one leads to the other. */
export type Choice = {
  level?: number;
  topic?: string;
  /** Without it, the ones that are left. */
  show?: Exclude<Shown, 'left'>;
  /** Each has to begin a word of the line, in either language. */
  words?: string;
};

export function readChoice({ level, topic, show, words }: Record<string, unknown>): Choice {
  const shown = SHOWN.find((one) => one === show);
  return {
    ...(typeof topic === 'string' ? { topic } : Number.isInteger(level) && { level: level as number }),
    ...(shown && shown !== 'left' && { show: shown }),
    // An address with "words=7" gives a number.
    ...((typeof words === 'string' || typeof words === 'number') && words !== '' && { words: `${words}` }),
  };
}

type Course = { topics: AdminTopic[]; lines: AdminLine[] };

/** The lines of the level or the topic, whether they're checked or not. */
export function linesIn({ topics, lines }: Course, { level, topic }: Pick<Choice, 'level' | 'topic'>) {
  if (topic) return lines.filter((line) => line.topicId === topic);
  if (!level) return lines;
  const inLevel = new Set(topics.filter((one) => one.level === level).map(({ id }) => id));
  return lines.filter((line) => inLevel.has(line.topicId));
}

export function chosen(
  course: Course,
  choice: Choice,
  { stateOf, soundOf }: Pick<Snapshot, 'stateOf' | 'soundOf'>,
): AdminLine[] {
  const typed = fold(choice.words ?? '')
    .split(' ')
    .filter(Boolean);
  const isShown = (line: AdminLine) => {
    if (choice.show === 'all') return true;
    if (choice.show === 'silent') return !line.recording;
    const state = stateOf(line);
    if (choice.show === 'text') return state.text?.isRight === false;
    // Learners still hear the wrong one, also when there's a new one to listen to.
    if (choice.show === 'sound')
      return [state.sound, line.recording && soundOf(line.recording.hash)].some(
        (sound) => sound?.isRight === false,
      );
    return state.isLeft;
  };
  const hasWords = ({ lt, en }: AdminLine) => {
    const words = fold(`${lt} ${en}`).split(' ');
    return typed.every((start) => words.some((word) => word.startsWith(start)));
  };
  return linesIn(course, choice).filter((line) => hasWords(line) && isShown(line));
}

/** The same lines, beginning after the one that was checked last, and coming back to the ones before it. */
export function goOnAfter(course: Course, lines: AdminLine[], lastLineId: string | null): AdminLine[] {
  const places = new Map(course.lines.map(({ id }, place) => [id, place]));
  const last = places.get(lastLineId ?? '') ?? -1;
  const isLater = ({ id }: AdminLine) => (places.get(id) ?? 0) > last;
  return [...lines.filter(isLater), ...lines.filter((line) => !isLater(line))];
}
