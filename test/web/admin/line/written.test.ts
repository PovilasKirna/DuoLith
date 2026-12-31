import { expect, test } from 'vitest';
import { isSame, replaceWord, whereIn } from '@/admin/line/written';
import type { LineToEdit, WrittenLine } from '@/api/admin';
import { topics } from '../lines';

const PHRASE: WrittenLine = {
  kind: 'phrase',
  lt: 'Megstu kavą, nemegstu arbatos.',
  en: 'I like coffee.',
  alternatives: ['Aš megstu kavą.'],
  decoys: ['megstu', 'nori'],
};

test('a word is replaced everywhere, with its capital, and not inside other words', () => {
  expect(replaceWord(PHRASE, 'megstu', 'mėgstu')).toEqual({
    ...PHRASE,
    lt: 'Mėgstu kavą, nemegstu arbatos.',
    alternatives: ['Aš mėgstu kavą.'],
    decoys: ['mėgstu', 'nori'],
  });
});

test('a word next to a Lithuanian letter is another word', () => {
  const line: WrittenLine = { kind: 'word', lt: 'žąsis sis', en: 'goose' };
  expect(replaceWord(line, 'sis', 'šis')).toEqual({ ...line, lt: 'žąsis šis' });
});

test('syllables that were typed and taken out again change nothing', () => {
  const word: WrittenLine = { kind: 'word', lt: 'kava', en: 'coffee' };
  expect(isSame({ ...word, syllables: null }, word)).toBe(true);
  expect(isSame({ ...word, syllables: 'ka-VA' }, word)).toBe(false);
});

test('the order of the fields doesn’t matter', () => {
  const { en, ...rest } = PHRASE;
  expect(isSame({ en, ...rest }, PHRASE)).toBe(true);
  expect(isSame({ ...PHRASE, decoys: [] }, PHRASE)).toBe(false);
});

test('it says where a line is used', () => {
  const where = (...usedIn: LineToEdit['usedIn']) =>
    whereIn({ topicId: 'raides', usedIn } as LineToEdit, topics);
  const own = { topicId: 'raides', lesson: 1, isPractice: false };
  expect(where()).toBe('no lesson');
  expect(where(own)).toBe('lesson 1');
  expect(where(own, { ...own, isPractice: true }, { ...own, topicId: 'orai', lesson: 3 })).toBe(
    'lesson 1, Practice 1 and lesson 3 of Orai',
  );
});
