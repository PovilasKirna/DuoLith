import type { Recording, RecordingOrder, RecordingProblem, Voice, Way } from '@/api/admin';
import { normalise } from '@/engine/text';
import type { Entry } from './entries';
import { capital, voiceName } from './words';

/** The ways to make a new one. Those from a list were cut apart by a tool. */
export type NewWay = Exclude<Way, 'list'>;

/** What someone can change before pressing the button. */
export type HowMade = { voice: Voice; way: NewWay; reads: string; meaning: string };

/** As many letters as the server takes. */
export const MAX_LENGTH = 200;

export const WAYS: Record<Way, string> = {
  alone: 'Alone',
  'words-before': 'With words before it',
  sentence: 'In a sentence',
  list: 'From a list of words',
};

/** Rima and Žilvinas are native speakers, so they come first. */
export const VOICES: Voice[] = ['rima', 'zilvinas', 'alice', 'george', 'jessica', 'will'];
const MEN: Voice[] = ['zilvinas', 'george', 'will'];

const asSentence = (text: string) => {
  const words = capital(text.trim());
  return /[.!?…]$/.test(words) ? words : `${words}.`;
};

/** What the voice reads if nobody changes it. */
export function readsFor(way: NewWay, text: string): string {
  if (way === 'alone') return asSentence(text);
  const sentence = `Čia yra ${text.trim().replace(/[.!?…]+$/, '')}.`;
  return way === 'sentence' ? sentence : `${sentence} ${asSentence(text)}`;
}

/** A single word sounds wrong alone. A man stays a man, because "I'm glad" has another ending for a woman. */
export function usualWay({ lt, recording, inTalksBy }: Entry): HowMade {
  const way = normalise(lt).includes(' ') ? 'alone' : 'words-before';
  const voice = inTalksBy ?? (recording && MEN.includes(recording.voice) ? 'zilvinas' : 'rima');
  return { voice, way, reads: readsFor(way, lt), meaning: '' };
}

const clean = (text: string) => text.normalize('NFC').trim();

/** ElevenLabs takes one credit for each letter, with spaces. */
export const priceOf = ({ reads }: Pick<HowMade, 'reads'>) => clean(reads).length;
export const inCredits = (count: number) =>
  count === 1 ? '1 credit' : `${count.toLocaleString('en-GB')} credits`;

/** Why it can't be made like this. The server says the same, and it would be paid for nothing. */
export function problemWith({ way, reads, meaning }: HowMade, text: string): string | null {
  const [said, wanted] = [normalise(reads), normalise(text)];
  const last = asSentence(text);
  // ElevenLabs takes what's in brackets as directions, such as [whispers].
  const all = way === 'sentence' ? reads + meaning : reads;
  if (/[[\]<>{}]/.test(all)) return 'Leave out the brackets.';
  if (/\p{C}/u.test(all)) return 'There’s an invisible character in it. Type it instead of pasting it.';
  if (way === 'alone') return said === wanted ? null : `The voice has to read “${last}”`;
  if (way === 'words-before') {
    const sentences = clean(reads)
      .split(/(?<=[.!?…])\s+/)
      .map(normalise)
      .filter(Boolean);
    return sentences.length > 1 && sentences.at(-1) === wanted
      ? null
      : `Write another sentence first, and “${last}” at the end.`;
  }
  if (said === wanted || !` ${said} `.includes(` ${wanted} `))
    return `Write a sentence with “${text}” in it.`;
  return clean(meaning) ? null : 'Say what the sentence means in English.';
}

export const orderOf = (how: HowMade, text: string): RecordingOrder => ({
  id: crypto.randomUUID(),
  text,
  voice: how.voice,
  way: how.way,
  reads: clean(how.reads),
  credits: priceOf(how),
  meaning: how.way === 'sentence' ? clean(how.meaning) : null,
});

/** What went wrong, and whether it cost something. */
export const PROBLEMS: Record<NonNullable<RecordingProblem>, string> = {
  'no-credits': 'There are no credits left for this month, so nothing was made. It cost nothing.',
  refused: 'ElevenLabs refused it. It cost nothing.',
  'no-answer': 'There was no answer. It may have cost credits, so look at the list before you try again.',
  'not-cut': 'The words before it ran into the word, so it couldn’t be cut out. The credits are gone.',
  'not-saved': 'It was made, but it couldn’t be saved. The credits are gone.',
};

/** When the connection was gone for so long that the page gave up. */
export const LOST =
  'The connection was gone, so the new one may be there already. “Look again” finds out, and never pays twice.';

/** Those from before the panel have a number. */
export const nameOf = ({ voice, number }: Pick<Recording, 'voice' | 'number'>) =>
  number ? `${voiceName(voice)}, the first one` : voiceName(voice);
