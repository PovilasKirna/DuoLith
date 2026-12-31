import { kate, senas } from '@test/helpers/words';
import { expect, test } from 'vitest';
import { endingIn, formRows } from '@/engine/word-forms';

test('the part that all forms have in common stays apart from the ending', () => {
  const rows = formRows(kate);
  expect(rows.map(({ of }) => of)).toEqual([
    'nominative',
    'genitive',
    'dative',
    'accusative',
    'instrumental',
    'locative',
    'vocative',
  ]);
  expect(rows[1]).toEqual({
    of: 'genitive',
    one: { stem: 'ka', ending: 'tės' },
    many: { stem: 'ka', ending: 'čių' },
  });
});

test('a word without one of the two has no forms there', () => {
  expect(formRows({ ...kate, one: null })[0]).toMatchObject({
    one: null,
    many: { stem: 'ka', ending: 'tės' },
  });
});

test.each([
  ['Čia yra kat[ė].', 'katė', 'Čia yra ', 'ka', 'tė', '.'],
  ['Katės miega.', 'katės', '', 'Ka', 'tės', ' miega.'],
  ['Akatės ir katės.', 'katės', 'Akatės ir ', 'ka', 'tės', '.'],
])('the ending of the word in %s is apart', (line, form, before, stem, ending, after) => {
  expect(endingIn(line, form, [kate])).toEqual({ before, stem, ending, after });
});

test('a line that no longer says it stays whole', () => {
  expect(endingIn('Šuo miega.', 'katė', [kate])).toBeNull();
});

test('an adjective can be in both genders', () => {
  expect(endingIn('Matau seną pilį.', 'seną', senas)).toMatchObject({ stem: 'sen', ending: 'ą' });
  expect(endingIn('Senai nemačiau senos pilies.', 'senos', senas)).toMatchObject({
    before: 'Senai nemačiau ',
    ending: 'os',
  });
});
