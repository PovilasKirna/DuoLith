import { course, seeded, wordItem } from '@test/helpers/engine';
import { expect, test } from 'vitest';
import { markSpelling } from '@/engine/judge';
import { syllablesOf, syllableTiles } from '@/engine/syllables';
import type { Word } from '@/types';

const word = (lt: string, ...parts: string[]): Word => ({
  ...wordItem('w', lt, ''),
  syllables: { parts, louder: 0 },
});

test('the syllables keep the capital of a name', () => {
  expect(syllablesOf(word('Lietuva', 'lie', 'tu', 'va'))).toEqual(['Lie', 'tu', 'va']);
  expect(syllablesOf(wordItem('w', 'Lietuva', ''))).toEqual([]);
});

test('a word whose accents are letters of their own can be built too', () => {
  const apart = word('sąsiuvinis'.normalize('NFD'), 'są', 'siu', 'vi', 'nis');
  expect(syllablesOf(apart)).toEqual(['są', 'siu', 'vi', 'nis']);
  expect(markSpelling(apart, 'sąsiuvinis').ok).toBe(true);
});

test('the wrong tiles look like the right ones, and none is one of them', () => {
  const parts = ['krep', 'ši', 'nis'];
  for (let seed = 1; seed < 40; seed++) {
    const tiles = syllableTiles(word('krepšinis', ...parts), seeded(seed));
    expect(tiles).toHaveLength(6);
    expect(new Set(tiles).size).toBe(6);
    expect(tiles).toEqual(expect.arrayContaining(parts));
    const alike = /^(kr[eėę]p?|[sš][iįy]|n[iįy][sš]?)$/;
    for (const tile of tiles.filter((each) => each !== 'krep')) expect(tile).toMatch(alike);
  }
});

test('a long word gets two wrong tiles, and a syllable that comes twice is there twice', () => {
  const tiles = syllableTiles(word('papasakoti', 'pa', 'pa', 'sa', 'ko', 'ti'), seeded(1));
  expect(tiles).toHaveLength(7);
  expect(tiles.filter((tile) => tile === 'pa')).toHaveLength(2);
});

test('the words of the tests are cut where they can be put together again', () => {
  const said = course.items.filter((item): item is Word => item.kind === 'word' && !!item.syllables);
  expect(said).not.toHaveLength(0);
  for (const each of said) expect(syllablesOf(each).join('')).toBe(each.lt);
});
