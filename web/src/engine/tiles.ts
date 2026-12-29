import type { Phrase } from '@/types';
import { type Random, shuffle } from './random';
import { normalise, plain, wordsOf } from './text';

/* Word tiles for building a sentence: its own words, and a few that don't belong. */

const SPARE_LITHUANIAN = ['kaina', 'medis', 'pyragas', 'sąskaita', 'namas'];
const SPARE_ENGLISH = ['price', 'tea', 'soup', 'card', 'tree', 'bill'];

function withSpares(tiles: string[], spares: string[], count: number, random: Random) {
  const used = new Set(tiles.map(normalise));
  const wrong = shuffle(
    spares.filter((spare) => !used.has(normalise(spare))),
    random,
  ).slice(0, count);
  return shuffle([...tiles, ...wrong], random);
}

export const lithuanianWords = (phrase: Phrase) => wordsOf(plain(phrase.lt).toLowerCase());

export function lithuanianTiles(phrase: Phrase, random: Random): string[] {
  const spares = phrase.decoys.length ? phrase.decoys.map((word) => word.toLowerCase()) : SPARE_LITHUANIAN;
  return withSpares(lithuanianWords(phrase), spares, 2, random);
}

export function englishTiles(phrase: Phrase, random: Random): string[] {
  const tiles = wordsOf(phrase.en).map((word, i) =>
    i > 0 || /^I(['’]|$)/.test(word) ? word : word.toLowerCase(),
  );
  return withSpares(tiles, SPARE_ENGLISH, tiles.length < 3 ? 3 : 2, random);
}
