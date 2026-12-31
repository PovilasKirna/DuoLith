import { expect, test } from 'vitest';
import { endingAfter, inWords } from '@/site/guides/numbers';

test.each([
  [1, 'vienas', 'one'],
  [2, 'du', 'few'],
  [9, 'devyni', 'few'],
  [10, 'dešimt', 'lots'],
  [11, 'vienuolika', 'lots'],
  [12, 'dvylika', 'lots'],
  [19, 'devyniolika', 'lots'],
  [20, 'dvidešimt', 'lots'],
  [21, 'dvidešimt vienas', 'one'],
  [35, 'trisdešimt penki', 'few'],
  [60, 'šešiasdešimt', 'lots'],
  [99, 'devyniasdešimt devyni', 'few'],
  [100, 'šimtas', 'lots'],
])('%i is %s', (number, words, ending) => {
  expect(inWords(number)).toBe(words);
  expect(endingAfter(number)).toBe(ending);
});
