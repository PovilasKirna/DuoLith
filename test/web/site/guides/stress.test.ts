import { readFileSync } from 'node:fs';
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
/** The grave, acute and tilde. */
const MARK = /[\u0300\u0301\u0303]/u;
const withoutMarks = (text: string) => text.normalize('NFD').replace(new RegExp(MARK, 'gu'), '').normalize();

const inUniMorph = readFileSync('data/unimorph-lit.tsv', 'utf8')
  .split('\n')
  .map((line) => line.split('\t'))
  .map(([word = '', form = '', tag = '']) => ({ word: withoutMarks(word), form, tag: tag.trim() }));

/** "ka-VA" as a dictionary marks it says which syllable has the mark. */
function louderIn(form: string, parts: string[]) {
  let rest = form.normalize('NFD');
  return parts.findIndex((part) => {
    let letters = part.normalize('NFD').length;
    let at = 0;
    while (at < rest.length && (letters > 0 || MARK.test(rest.charAt(at)))) {
      if (!MARK.test(rest.charAt(at))) letters--;
      at++;
    }
    const piece = rest.slice(0, at);
    rest = rest.slice(at);
    return MARK.test(piece);
  });
}

function check(word: string, tag: string, written: string) {
  const { lt, syllables } = said(written);
  const form = inUniMorph.find((row) => row.word === word && row.tag === `N;${tag}`)?.form ?? '';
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

test('so are the examples', () => {
  check('saulė', 'NOM;SG', 'SAU-lė');
  check('pieštukas', 'NOM;SG', 'pieš-TU-kas');
  check('mokykla', 'NOM;SG', 'mo-kyk-LA');
  check('draugas', 'NOM;SG', 'DRAU-gas');
  check('vakaras', 'NOM;SG', 'VA-ka-ras');
  check('dovana', 'NOM;PL', 'DO-va-nos');
  check('dovana', 'GEN;SG', 'do-va-NOS');
  check('vaisius', 'NOM;SG', 'VAI-sius');
  check('vaisius', 'ACC;PL', 'vai-SIUS');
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
