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
  ['Čia yra kat[ė].', 'Čia yra ', 'ka', 'tė', '.'],
  ['Katės miega.', '', 'Ka', 'tės', ' miega.'],
  ['Matau katę!', 'Matau ', 'ka', 'tę', '!'],
])('finds the word in %s', (line, before, stem, ending, after) => {
  expect(endingIn(line, [kate])).toEqual({ before, stem, ending, after });
});

test('a word inside another one is not the word', () => {
  expect(endingIn('Akatės nėra.', [kate])).toBeNull();
});

test('an adjective is found in both genders', () => {
  expect(endingIn('Matau seną pilį.', senas)).toMatchObject({ stem: 'sen', ending: 'ą' });
  expect(endingIn('Senos pilys.', senas)).toMatchObject({ stem: 'Sen', ending: 'os' });
});
