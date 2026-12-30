import type { AdminLine } from '@/api/admin';
import type { LineState, Subject } from './checkbook';

export const capital = (words: string) => words.slice(0, 1).toUpperCase() + words.slice(1);

export const KINDS: Record<AdminLine['kind'], string> = {
  word: 'Word',
  phrase: 'Phrase',
  drill: 'Ending drill',
};

/** As people write them. The store and the course list have them in plain letters. */
const VOICES: Record<string, string> = { zilvinas: 'Žilvinas' };
export const voiceName = (voice: string) => VOICES[voice] ?? capital(voice);

export const wrongWords: Record<Subject, string> = { text: 'text is wrong', sound: 'sound is wrong' };

/** What counts for a line, in words. */
export function inWords({ text, sound }: LineState, hasSound: boolean): string {
  const wrong = [text, sound].filter((check) => check?.isRight === false);
  if (wrong.length) {
    const parts = wrong.map(
      (check) => check && wrongWords[check.subject] + (check.note ? `: ${check.note}` : ''),
    );
    return capital(parts.join('. The '));
  }
  if (text && sound) return 'Both are right';
  if (text) return hasSound ? 'Text is right, sound not checked' : 'Text is right, no sound yet';
  if (sound) return 'Sound is right, text not checked';
  return hasSound ? 'Not checked' : 'Not checked, no sound yet';
}

/** Who else has said it. Nobody has to be told what they said themselves. */
export function saidBy({ text, sound }: LineState): string | null {
  const others = [text, sound].flatMap((check) =>
    check && !check.isMine ? (check.by ?? 'Someone who left') : [],
  );
  return [...new Set(others)].join(' and ') || null;
}
