import { expect, test } from 'vitest';
import { placeFor, placesIn } from '@/admin/line/places';
import { EMPTY_TALK, renamed, repliesIn, withOneMore, withoutLine } from '@/admin/line/talk';
import { isFilledIn, replaceWord, type WrittenTalk } from '@/admin/line/written';
import { topic } from '../lines';

const turn = (who: string, lt: string) => ({ who, lt, en: lt });
const TALK: WrittenTalk = {
  ...EMPTY_TALK,
  en: 'At the café',
  turns: [turn('Ona', 'Vienas.'), turn('Jonas', 'Du.'), turn('Ona', 'Trys.'), turn('Jonas', 'Keturi.')],
  questions: [
    { question: 'Who?', answer: 'Ona', wrong: ['Jonas', 'Rima'] },
    { replyTo: 3, wrong: ['Penki.', 'Šeši.'] },
  ],
};
const asksFor = (talk: WrittenTalk) => talk.turns[talk.questions[1]?.replyTo ?? 0]?.lt;

test('the lines of someone with another name are still theirs', () => {
  expect(renamed(TALK, 0, 'The waiter').turns.map(({ who }) => who)).toEqual([
    ...['The waiter', 'Jonas', 'The waiter', 'Jonas'],
  ]);
});

test('one more line is by the other person', () => {
  expect(withOneMore({ ...TALK, turns: TALK.turns.slice(0, 3) }).turns.at(-1)).toEqual(turn('Jonas', ''));
});

test('only a line that answers the other person can be missing', () => {
  const turns = [turn('Ona', 'Vienas.'), turn('Ona', 'Du.'), turn('Jonas', 'Trys.')];
  expect(repliesIn({ turns })).toEqual([{ replyTo: 2, lt: 'Trys.' }]);
});

test('a question goes on asking for the same line, or else for the first one that can be missing', () => {
  const longer = {
    ...TALK,
    turns: [turn('Ona', 'Nulis.'), ...TALK.turns],
    questions: [
      { replyTo: 4, wrong: [] },
      { replyTo: 4, wrong: [] },
    ],
  };
  expect(asksFor(longer)).toBe('Keturi.');
  expect(asksFor(withoutLine(longer, 0))).toBe('Keturi.');
  expect(asksFor(withoutLine(TALK, 3))).toBe('Du.');
});

test('a talk needs all of its texts, and a question only its own', () => {
  expect(isFilledIn(TALK)).toBe(true);
  expect(isFilledIn(EMPTY_TALK)).toBe(false);
  expect(isFilledIn({ ...TALK, questions: [{ question: 'Who?', answer: '', wrong: ['Ona'] }] })).toBe(false);
  expect(isFilledIn({ ...TALK, questions: [{ replyTo: 1, wrong: ['Ona', ' '] }] })).toBe(false);
});

test('a word is replaced in the lines and in the wrong ones, and not in the English answers', () => {
  const fixed = replaceWord(TALK, 'penki', 'šeši') as WrittenTalk;
  expect(fixed.questions[1]?.wrong).toEqual(['Šeši.', 'Šeši.']);
  const named = replaceWord(TALK, 'jonas', 'petras') as WrittenTalk;
  expect(named.questions[0]).toEqual(TALK.questions[0]);
  expect((replaceWord(TALK, 'du', 'trys') as WrittenTalk).turns[1]?.lt).toBe('Trys.');
});

test('a talk only goes into Practice', () => {
  const food = { ...topic('maistas', 'Maistas', 'Food'), lessons: [[], []] };
  expect(placesIn(food, 'talk').map(({ value }) => value)).toEqual(['practice-1', 'practice-2']);
  expect(placesIn(food, 'phrase')).toHaveLength(4);
  expect(placeFor('talk', 'lesson-2')).toBe('practice-2');
  expect(placeFor('word', 'lesson-2')).toBe('lesson-2');
});
