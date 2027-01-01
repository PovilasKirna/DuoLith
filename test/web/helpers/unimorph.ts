import { readFileSync } from 'node:fs';

/* The nouns in UniMorph, which has stress marks as a dictionary writes them. */

/** The grave, acute and tilde. */
export const MARK = /[\u0300\u0301\u0303]/u;
export const withoutMarks = (text: string) =>
  text.normalize('NFD').replace(new RegExp(MARK, 'gu'), '').normalize();

export const inUniMorph = readFileSync('data/unimorph-lit.tsv', 'utf8')
  .split('\n')
  .map((line) => line.split('\t'))
  .map(([word = '', form = '', tag = '']) => ({ word: withoutMarks(word), form, tag: tag.trim() }));

/** A form with its mark: "galvõs" for galva and "GEN;SG". */
export function marked(word: string, tag: string) {
  const form = inUniMorph.find((row) => row.word === word && row.tag === `N;${tag}`)?.form;
  if (!form || !MARK.test(form.normalize('NFD')))
    throw new Error(`UniMorph has no stress for ${word} ${tag}`);
  return form.normalize();
}

/** Which of these syllables has the mark, from 0. */
export function louderIn(form: string, parts: string[]) {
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
