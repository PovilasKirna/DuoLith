/* The numbers from 1 to 100 in words, and what they do to the word after them. */

type InTwoParts = { start: string; end: string };

/** Up to nine they go with what they count: "du eurai", but "dvi dienos". The end is what differs. */
export const ONES: { withHe: InTwoParts; withShe: InTwoParts }[] = [
  ['vien', 'as', 'vien', 'a'],
  ['d', 'u', 'd', 'vi'],
  ['trys', '', 'trys', ''],
  ['keturi', '', 'keturi', 'os'],
  ['penki', '', 'penki', 'os'],
  ['šeši', '', 'šeši', 'os'],
  ['septyni', '', 'septyni', 'os'],
  ['aštuoni', '', 'aštuoni', 'os'],
  ['devyni', '', 'devyni', 'os'],
  ['dešimt', '', 'dešimt', ''],
].map(([heStart = '', heEnd = '', sheStart = '', sheEnd = '']) => ({
  withHe: { start: heStart, end: heEnd },
  withShe: { start: sheStart, end: sheEnd },
}));

const endingIn = (end: string, starts: string): InTwoParts[] =>
  starts.split(' ').map((start) => ({ start, end }));
/** From 11. */
export const TEENS = endingIn('lika', 'vienuo dvy try keturio penkio šešio septynio aštuonio devynio');
/** From 20. */
export const TENS = [
  ...endingIn('dešimt', 'dvi tris keturias penkias šešias septynias aštuonias devynias'),
  { start: 'šimtas', end: '' },
];

export const inOne = (parts: InTwoParts | undefined) => (parts ? parts.start + parts.end : '');

/** As it's said before euras: "dvidešimt vienas". */
export function inWords(number: number): string {
  if (number <= 10) return inOne(ONES[number - 1]?.withHe);
  if (number < 20) return inOne(TEENS[number - 11]);
  const [tens, ones] = [inOne(TENS[Math.floor(number / 10) - 2]), number % 10];
  return ones ? `${tens} ${inWords(ones)}` : tens;
}

/** The last word of the number decides, so 21 is like 1, but 11 isn't. */
export function endingAfter(number: number): 'one' | 'few' | 'lots' {
  const ones = number % 10;
  if (ones === 0 || (number > 10 && number < 20)) return 'lots';
  return ones === 1 ? 'one' : 'few';
}
