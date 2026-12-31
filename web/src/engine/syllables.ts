import type { Word } from '@/types';
import { type Random, shuffle } from './random';

/** The syllables with the capitals that the word has: "Lie", "tu", "va". */
export function syllablesOf({ lt, syllables }: Pick<Word, 'lt' | 'syllables'>): string[] {
  const text = lt.normalize();
  let from = 0;
  // An app from before words had syllables can have saved the course without them.
  return (syllables?.parts ?? []).map((part) => {
    const at = from;
    from += part.length;
    return text.slice(at, from);
  });
}

const FEWEST_TILES = 6;
const FEWEST_WRONG = 2;
const EASY_TO_MIX_UP = ['sš', 'zž', 'cč', 'eėę', 'iįy', 'uųū', 'aą'];

/** The syllables of a word, and others that are spelled a little wrong. In any order. */
export function syllableTiles(word: Word, random: Random): string[] {
  const parts = syllablesOf(word);
  const wrong = new Set(shuffle(parts.flatMap(misspelled), random));
  for (const part of parts) wrong.delete(part);
  const count = Math.max(FEWEST_WRONG, FEWEST_TILES - parts.length);
  return shuffle([...parts, ...[...wrong].slice(0, count)], random);
}

function misspelled(part: string): string[] {
  const letters = [...part];
  const mixedUp = letters.flatMap((letter, i) =>
    [...(EASY_TO_MIX_UP.find((alike) => alike.includes(letter)) ?? '')].map((other) =>
      letters.with(i, other).join(''),
    ),
  );
  const withoutLast = /[aąeėęiįyouųū][^aąeėęiįyouųū]$/.test(part) ? [part.slice(0, -1)] : [];
  return [...mixedUp, ...withoutLast];
}
