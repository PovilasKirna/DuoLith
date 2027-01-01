import { inUniMorph, louderIn, MARK, marked, withoutMarks } from '@test/helpers/unimorph';
import { expect, test } from 'vitest';
import { CASES, PATTERNS, said } from '@/site/guides/stress';

const SHORT = {
  nominative: 'NOM',
  genitive: 'GEN',
  dative: 'DAT',
  accusative: 'ACC',
  instrumental: 'INST',
  locative: 'LOC',
  vocative: 'VOC',
};
function check(word: string, tag: string, written: string) {
  const { lt, syllables } = said(written);
  const form = marked(word, tag);
  expect(withoutMarks(form), `${word} ${tag}`).toBe(lt);
  expect(syllables?.louder, `${form} is not ${written}`).toBe(louderIn(form, syllables?.parts ?? []));
}

test.each(PATTERNS)('$itemId is louder where UniMorph has the mark', ({ one, many }) => {
  const word = said(one[0]).lt;
  CASES.forEach((of, at) => {
    check(word, `${SHORT[of]};SG`, one[at] ?? '');
    check(word, `${SHORT[of]};PL`, many[at] ?? '');
  });
});

test('the patterns are on the ending as often as the guide says', () => {
  const onEnding = ({ one, many }: (typeof PATTERNS)[number]) =>
    [...one, ...many].filter((form) => said(form).syllables?.louder !== 0).length;
  expect(PATTERNS.map(onEnding)).toEqual([0, 3, 7, 9]);
});

test('the two rules for nouns have no exception in UniMorph', () => {
  const ending = (tag: string, letters: string) =>
    inUniMorph.filter(
      ({ form, tag: its }) =>
        its === tag &&
        MARK.test(form.normalize('NFD')) &&
        new RegExp(`(${letters})$`).test(withoutMarks(form)),
    );
  const nouns = ending('N;NOM;SG', 'as');
  const seen = ending('N;ACC;SG', '[ąęįų]');
  expect(nouns.length).toBeGreaterThan(200);
  expect(seen.length).toBeGreaterThan(500);
  // The mark would be on the last vowel.
  const louderAtTheEnd = [...nouns, ...seen].filter(({ form }) =>
    /[aeiu]\u0328?[\u0300\u0301\u0303]s?$/u.test(form.normalize('NFD')),
  );
  expect(louderAtTheEnd).toEqual([]);
});
