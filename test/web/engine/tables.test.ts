import { gerti, seeded } from '@test/helpers/engine';
import { expect, test } from 'vitest';
import { markTable, stemOf, tableGaps } from '@/engine/tables';

const buti = { ...gerti, lt: 'būti', forms: ['esu', 'esi', 'yra', 'esame', 'esate'] };
const future = { ...gerti, forms: ['gersiu', 'gersi', 'gers', 'gersime', 'gersite'] };

test('three forms are missing, and one more tile has no place', () => {
  const missing = new Set<number>();
  for (let seed = 1; seed < 30; seed++) {
    const { gaps, tiles } = tableGaps(gerti, seeded(seed));
    expect(gaps).toEqual([...new Set(gaps)].sort());
    const right = gaps.map((at) => gerti.forms[at]);
    expect(right).toHaveLength(3);
    const [wrong, ...more] = tiles.filter((tile) => !right.includes(tile));
    expect(gerti.decoys).toContain(wrong);
    expect(more).toEqual([]);
    for (const at of gaps) missing.add(at);
  }
  expect(missing.size).toBe(5);
});

test('each form has to be in its own place', () => {
  expect(markTable(gerti, [1, 3, 4], ['geri', 'geriame', 'geriate']).ok).toBe(true);
  expect(markTable(gerti, [1, 3, 4], ['geri', 'geriate', 'geriame']).ok).toBe(false);
});

test.each([
  [gerti, [1, 3, 4], 'tu ends in -i, mes in -iame and jūs in -iate.'],
  [gerti, [0, 1, 2], 'aš ends in -iu, tu in -i and jis in -ia.'],
  [future, [0, 1, 2], 'aš ends in -siu, tu in -si and jis in -s.'],
  // These don't begin alike.
  [buti, [0, 2, 3], 'aš esu, jis yra and mes esame.'],
])('the note says what belongs in the gaps: %#', (table, gaps, note) => {
  expect(markTable(table, gaps, []).note).toBe(note);
});

test('the stem is what all forms begin with, if that says anything', () => {
  expect(stemOf(gerti.forms)).toBe('ger');
  expect(stemOf(buti.forms)).toBe('');
  expect(stemOf(['einu', 'eini', 'eina', 'einame', 'einate'])).toBe('ein');
});
