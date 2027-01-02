// @vitest-environment node

import { drillItem, phraseItem, wordItem } from '@test/helpers/engine';
import { describe, expect, test } from 'vitest';
import { judge, markDrill, markMeaning, markPicture, splitDrill } from '@/engine/judge';

const thanks = phraseItem('Ačiū, mama!', 'Thank you, Mum!', ['Dėkui, mama!']);
const day = phraseItem('Laba diena!', 'Good day!');

describe('Lithuanian answers', () => {
  test.each(['Ačiū, mama!', 'ačiū mama', '  AČIŪ   mama ', 'dėkui mama'])('accepts %j', (text) => {
    expect(judge.lithuanian(text, thanks)).toEqual({ ok: true, showAnswer: true });
  });

  test('forgives missing marks, and says so', () => {
    expect(judge.lithuanian('aciu mama', thanks)).toEqual({
      ok: true,
      note: 'Watch the letters:',
      noteLt: 'Ačiū, mama!',
      showAnswer: true,
    });
    expect(judge.lithuanian('aciu mama', thanks, { strict: true }).ok).toBe(false);
  });

  test('never forgives a wrong mark, which can be another case', () => {
    expect(judge.lithuanian('laba dieną', day)).toEqual({
      ok: false,
      note: 'Right word, wrong ending: dieną should be diena.',
      showAnswer: true,
    });
  });

  test('says when only the endings are wrong', () => {
    expect(judge.lithuanian('labas dienos', day).note).toBe(
      'Right words, wrong ending: labas should be laba, dienos should be diena.',
    );
    expect(judge.lithuanian('laba naktis', day).note).toBeUndefined();
    expect(judge.lithuanian('diena', day).note).toBeUndefined();
  });

  test('a dictated line has to be the line that was heard', () => {
    expect(judge.lithuanian('dėkui mama', thanks, { heard: true }).ok).toBe(false);
  });
});

test('English is compared without case or punctuation', () => {
  expect(judge.english('thank you mum', thanks).ok).toBe(true);
  expect(judge.english('thank you', thanks).ok).toBe(false);
});

describe('drills', () => {
  const sugar = drillItem(
    'Kava be cukr[aus].',
    [
      { text: 'ų', name: 'plural genitive' },
      { text: 'aus', name: 'genitive' },
    ],
    'be (without) takes the genitive.',
  );

  test.each([
    [sugar, ['Kava be ', 'cukr', 'aus', '.']],
    [drillItem('[š]uo', []), ['', '', 'š', 'uo']],
    [drillItem('Parkas yra [už] mokyklos.', []), ['Parkas yra ', '', 'už', ' mokyklos.']],
  ])('splits a line around its gap', (drill, parts) => {
    const { before, stem, answer, after } = splitDrill(drill);
    expect([before, stem, answer, after]).toEqual(parts);
  });

  test('names the picked form before the rule, only when it is wrong', () => {
    expect(markDrill(sugar, 'aus')).toEqual({
      ok: true,
      showAnswer: true,
      note: 'be (without) takes the genitive.',
    });
    expect(markDrill(sugar, 'ų')).toEqual({
      ok: false,
      showAnswer: true,
      note: 'cukrų is the plural genitive. be (without) takes the genitive.',
    });
  });

  test('a letter has no form to name', () => {
    const dog = drillItem('[š]uo', [{ text: 's', name: null }], 'š sounds like sh.');
    expect(markDrill(dog, 's')).toEqual({ ok: false, showAnswer: true, note: 'š sounds like sh.' });
  });
});

test('a wrong word is explained by what it means', () => {
  const cat = wordItem('cat', 'katė', 'cat');
  const dog = wordItem('dog', 'šuo', 'dog');
  expect(markPicture(cat, cat)).toEqual({ ok: true });
  expect(markPicture(cat, dog)).toEqual({ ok: false, note: 'šuo is “dog”.' });
  expect(markMeaning(cat, cat)).toEqual({ ok: true, showAnswer: true });
  expect(markMeaning(cat, dog)).toEqual({ ok: false, showAnswer: true, note: '“dog” is šuo.' });
});
