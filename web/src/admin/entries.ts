import type { AdminLine, Recording, Voice } from '@/api/admin';
import { normalise } from '@/engine/text';

/**
 * One thing to check. For most lines, that's the text with its sound. A talk is one for the text of all of it, and one
 * more for the sound of each of its lines.
 */
export type Entry = AdminLine & {
  /** The line of the course. `id` is another one for each line of a talk. */
  lineId: string;
  about: 'text and sound' | 'text' | 'sound';
  /** Whose voice it has to be, because the same person says more in that talk. */
  inTalksBy: Voice | null;
};

const NO_SOUND = { recording: null, newRecordings: 0, newest: null };

export function entriesOf(line: AdminLine): Entry[] {
  const all = { ...line, lineId: line.id, inTalksBy: null };
  if (!line.talk) return [{ ...all, about: 'text and sound' }];
  return [
    { ...all, ...NO_SOUND, about: 'text' },
    // Without a voice there's something wrong with the talk, and it says so.
    ...line.talk.turns.flatMap(({ who, voice, ...turn }, at) =>
      voice
        ? [
            {
              ...all,
              ...turn,
              id: `${line.id}~${at + 1}`,
              about: 'sound' as const,
              inTalksBy: voice,
              talk: null,
            },
          ]
        : [],
    ),
  ];
}

/** What to call it. All the Lithuanian of a talk would be too long. */
export const isTalk = ({ kind, inTalksBy }: Pick<Entry, 'kind' | 'inTalksBy'>) =>
  kind === 'talk' && !inTalksBy;

export const isSilent = ({ about, recording }: Entry) => about !== 'text' && !recording;
/** Of a talk, when one of its lines has no sound. */
export const hasSilence = (line: AdminLine) => entriesOf(line).some(isSilent);

/** Recordings are of words, so what has the same words has the same ones to choose from. */
export const hasSameWords = (one: { lt: string }, other: { lt: string }) =>
  normalise(one.lt) === normalise(other.lt);

type Played = Pick<AdminLine, 'lt' | 'recording' | 'newRecordings' | 'newest'>;
type Change = (played: Played, inTalksBy: Voice | null) => Partial<Played> | null;

/** Changes what these words play, in ordinary lines and in those of talks. */
function change(lines: AdminLine[], words: { lt: string }, to: Change): AdminLine[] {
  const changed = <One extends Played>(one: One, inTalksBy: Voice | null): One =>
    hasSameWords(one, words) ? { ...one, ...to(one, inTalksBy) } : one;
  return lines.map((line) => {
    if (!line.talk) return changed(line, null);
    const turns = line.talk.turns.map((turn) => (turn.voice ? changed(turn, turn.voice) : turn));
    return { ...line, talk: { ...line.talk, turns } };
  });
}

/** One that says more than the line would give away what comes next. */
const fits = (inTalksBy: Voice, { voice, way }: Recording) => voice === inTalksBy && way !== 'sentence';

/** A recording was made, so there's one more to choose from. */
export const withNew = (lines: AdminLine[], words: { lt: string }, newest: Recording) =>
  change(lines, words, ({ newRecordings }, inTalksBy) =>
    !inTalksBy || fits(inTalksBy, newest) ? { newRecordings: newRecordings + 1, newest } : null,
  );

/** For someone who can't choose one, and listens to what learners hear. */
export const withoutNew = (line: AdminLine): AdminLine => ({
  ...line,
  newest: null,
  talk: line.talk && { ...line.talk, turns: line.talk.turns.map((turn) => ({ ...turn, newest: null })) },
});

/** It was chosen. What was chosen for everywhere is also right for a line of a talk that has nothing else. */
export const withChosen = (lines: AdminLine[], entry: Entry, recording: Recording) =>
  change(lines, entry, (played, inTalksBy) => {
    const isForAll = !entry.inTalksBy && !!inTalksBy && !played.recording && fits(inTalksBy, recording);
    return inTalksBy === entry.inTalksBy || isForAll ? { ...NO_SOUND, recording } : null;
  });

/**
 * Whether a choice for everywhere can change a talk that has a sound already. Only the server knows if that one was chosen
 * for talks, and then it stays.
 */
export const mayChangeTalks = (lines: AdminLine[], { lt, inTalksBy }: Entry) =>
  !inTalksBy &&
  lines.some(({ talk }) => talk?.turns.some((turn) => turn.recording && hasSameWords(turn, { lt })));
