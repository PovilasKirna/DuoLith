import type { AdminTopic } from '@/api/admin';
import { fold } from '@/engine/text';
import type { Snapshot } from './checkbook';
import { type Entry, isSilent } from './entries';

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

type Course = { topics: AdminTopic[]; entries: Entry[] };

/** What belongs to the level or the topic, whether they're checked or not. */
export function entriesIn({ topics, entries }: Course, { level, topic }: Pick<Choice, 'level' | 'topic'>) {
  if (topic) return entries.filter((entry) => entry.topicId === topic);
  if (!level) return entries;
  const inLevel = new Set(topics.filter((one) => one.level === level).map(({ id }) => id));
  return entries.filter((entry) => inLevel.has(entry.topicId));
}

export function chosen(
  course: Course,
  choice: Choice,
  { stateOf, soundOf }: Pick<Snapshot, 'stateOf' | 'soundOf'>,
): Entry[] {
  const typed = fold(choice.words ?? '')
    .split(' ')
    .filter(Boolean);
  const isShown = (entry: Entry) => {
    if (choice.show === 'all') return true;
    if (choice.show === 'silent') return isSilent(entry);
    const state = stateOf(entry);
    if (choice.show === 'text') return state.text?.isRight === false;
    // Learners still hear the wrong one, also when there's a new one to listen to.
    if (choice.show === 'sound')
      return [state.sound, entry.recording && soundOf(entry.recording.hash)].some(
        (sound) => sound?.isRight === false,
      );
    return state.isLeft;
  };
  const hasWords = ({ lt, en }: Entry) => {
    const words = fold(`${lt} ${en}`).split(' ');
    return typed.every((start) => words.some((word) => word.startsWith(start)));
  };
  return entriesIn(course, choice).filter((entry) => hasWords(entry) && isShown(entry));
}

/** The same ones, beginning after the line that was checked last, and coming back to the ones before it. */
export function goOnAfter(course: Course, entries: Entry[], lastLineId: string | null): Entry[] {
  const places = new Map(course.entries.map(({ id }, place) => [id, place]));
  // Of a talk, that's its text. The lines after it that are done aren't left any more.
  const last = places.get(lastLineId ?? '') ?? -1;
  const isLater = ({ id }: Entry) => (places.get(id) ?? 0) > last;
  return [...entries.filter(isLater), ...entries.filter((entry) => !isLater(entry))];
}
