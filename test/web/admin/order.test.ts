import { expect, test } from 'vitest';
import { type HowMade, orderOf, priceOf, problemWith, readsFor, usualWay } from '@/admin/order';
import { line, silent } from './lines';

const how = (change: Partial<HowMade>): HowMade => ({
  voice: 'rima',
  way: 'alone',
  reads: 'Tortas.',
  meaning: '',
  ...change,
});

test('one word is read after others, and more words alone', () => {
  expect(usualWay(silent(line('a', 'tortas', 'cake')))).toEqual(
    how({ way: 'words-before', reads: 'Čia yra tortas. Tortas.' }),
  );
  expect(usualWay(line('b', 'Kada tavo gimtadienis?', 'When is your birthday?'))).toEqual(
    how({ reads: 'Kada tavo gimtadienis?' }),
  );
  expect(readsFor('alone', 'labas rytas')).toBe('Labas rytas.');
  expect(readsFor('sentence', 'tortas')).toBe('Čia yra tortas.');
});

test('a line that a man says is said by a man again', () => {
  const said = line('a', 'Aš labai laimingas.', 'I am very happy.');
  const byGeorge = { ...said, recording: said.recording && { ...said.recording, voice: 'george' as const } };
  expect(usualWay(byGeorge).voice).toBe('zilvinas');
});

test('it costs a credit for each letter, and spaces around it are left out', () => {
  expect(priceOf(how({ reads: ' Čia yra tortas. Tortas. ' }))).toBe(23);
  expect(orderOf(how({ reads: ' Tortas. ', meaning: 'left from before' }), 'tortas')).toMatchObject({
    text: 'tortas',
    reads: 'Tortas.',
    credits: 7,
    meaning: null,
  });
});

test.each<[string, Partial<HowMade>, string | null]>([
  ['alone', {}, null],
  ['alone, and something else', { reads: 'Skanus tortas.' }, 'The voice has to read “Tortas.”'],
  ['nothing', { reads: '' }, 'The voice has to read “Tortas.”'],
  ['a direction', { reads: '[whispers] Tortas.' }, 'Leave out the brackets.'],
  [
    'a character that nobody sees',
    { reads: 'Tortas.\u200b' },
    'There’s an invisible character in it. Type it instead of pasting it.',
  ],
  ['a meaning that isn’t sent', { meaning: '[old]' }, null],
  ['words before it', { way: 'words-before', reads: 'Koks skanus! Tortas.' }, null],
  ['no words before it', { way: 'words-before' }, 'Write another sentence first, and “Tortas.” at the end.'],
  [
    'another word at the end',
    { way: 'words-before', reads: 'Čia yra tortas. Tortai.' },
    'Write another sentence first, and “Tortas.” at the end.',
  ],
  ['a sentence', { way: 'sentence', reads: 'Čia yra tortas.', meaning: 'This is a cake.' }, null],
  [
    'a sentence without its meaning',
    { way: 'sentence', reads: 'Čia yra tortas.' },
    'Say what the sentence means in English.',
  ],
  [
    'a sentence with only a part of the word',
    { way: 'sentence', reads: 'Čia yra tortasis.', meaning: 'x' },
    'Write a sentence with “tortas” in it.',
  ],
])('%s', (_, change, problem) => {
  expect(problemWith(how(change), 'tortas')).toBe(problem);
});
