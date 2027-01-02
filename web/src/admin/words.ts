import type { AdminLine, SavedCheck } from '@/api/admin';
import type { LineState, Subject } from './checkbook';
import type { Entry } from './entries';

export const capital = (words: string) => words.slice(0, 1).toUpperCase() + words.slice(1);

export const KINDS: Record<AdminLine['kind'], string> = {
  word: 'Word',
  phrase: 'Phrase',
  drill: 'Ending drill',
  table: 'Table',
  pair: 'Who and whom',
  number: 'Price, time or number',
  talk: 'Talk',
};

/** What kind of thing it is, as an editor would call it. */
export const kindOf = ({ kind, inTalksBy }: Entry) => (inTalksBy ? 'Line of a talk' : KINDS[kind]);

/** The kinds of exercise, as an editor would call them. */
export const EXERCISES: Record<string, string> = {
  picture: 'Picture',
  word: 'Word',
  syllables: 'Syllables',
  meaning: 'Meaning',
  sentence: 'Tiles',
  typing: 'Typing',
  'tap-hear': 'Tiles by ear',
  dictation: 'Typing by ear',
  letter: 'Letter',
  ending: 'Ending',
  table: 'Table',
  pair: 'Who and whom',
  number: 'Number',
  talk: 'Talk',
  reply: 'Reply',
  match: 'Pairs',
};

const NOT_IN_LITHUANIAN = ['meaning', 'pair', 'number', 'talk'];
/** Of an answer. */
export const languageOf = (exercise: string) => (NOT_IN_LITHUANIAN.includes(exercise) ? undefined : 'lt');

/** As people write them. The store and the course list have them in plain letters. */
const VOICES: Record<string, string> = { zilvinas: 'Žilvinas' };
export const voiceName = (voice: string) => VOICES[voice] ?? capital(voice);

export const wrongWords: Record<Subject, string> = { text: 'text is wrong', sound: 'sound is wrong' };

const UNCHECKED = {
  nothing: 'no sound yet',
  'the usual one': 'sound not checked',
  'a new one': 'new sound to hear',
};

/** What counts for it, in words. */
export function inWords(
  { text, sound }: LineState,
  heard: 'nothing' | 'the usual one' | 'a new one',
  about: Entry['about'],
): string {
  const wrong = [text, sound].filter((check) => check?.isRight === false);
  if (wrong.length) {
    const parts = wrong.map(
      (check) => check && wrongWords[check.subject] + (check.note ? `: ${check.note}` : ''),
    );
    return capital(parts.join('. The '));
  }
  if (about === 'text') return text ? 'Text is right' : 'Not checked';
  if (about === 'sound') return capital(sound ? 'sound is right' : UNCHECKED[heard]);
  if (text && sound) return 'Both are right';
  if (text) return `Text is right, ${UNCHECKED[heard]}`;
  if (sound) return 'Sound is right, text not checked';
  return heard === 'the usual one' ? 'Not checked' : `Not checked, ${UNCHECKED[heard]}`;
}

/** What was wrong with the recording that learners still hear, once there's a new one to listen to. */
export function oldInWords(old?: SavedCheck): string | null {
  if (old?.isRight !== false) return null;
  return `The old one sounds wrong${old.note ? `: ${old.note}` : ''}`;
}

const MINUTE = 60_000;

/** Such as "3 minutes ago", "today" or "12 December". */
export function whenWas(at: string, now = new Date()): string {
  const then = new Date(at);
  const minutes = Math.floor((now.getTime() - then.getTime()) / MINUTE);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes === 1 ? 'a minute ago' : `${minutes} minutes ago`;
  return then.toDateString() === now.toDateString() ? 'today' : dayOf(at, now);
}

/** Such as "12 December", with the year if it's another one. */
export function dayOf(at: string, now = new Date()): string {
  const then = new Date(at);
  const year = then.getFullYear() === now.getFullYear() ? undefined : 'numeric';
  return then.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year });
}

/** Who else has said it. Nobody has to be told what they said themselves. */
export function saidBy({ text, sound }: LineState): string | null {
  const others = [text, sound].flatMap((check) =>
    check && !check.isMine ? (check.by ?? 'Someone who left') : [],
  );
  return [...new Set(others)].join(' and ') || null;
}
