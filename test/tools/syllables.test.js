const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  syllablesOf = require('../../tools/syllables.js');

test('the syllable in capitals is the louder one', () =>
  assert.deepEqual(syllablesOf('šy-KREP-šis'), { parts: ['šy', 'krep', 'šis'], louder: 1 }));

test('a letter and an accent of its own are one letter', () =>
  assert.deepEqual(syllablesOf('ka-TE\u0307'), { parts: ['ka', 'tė'], louder: 1 }));
