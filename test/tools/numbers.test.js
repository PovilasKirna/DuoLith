const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  cases = require('../number-cases.json'),
  finish = require('../../tools/numbers.js');

// The API has to pass the same cases: NumberTests.cs.
for (const { text, shows, ...expected } of cases)
  test(`${text} shows ${shows}`, () => assert.deepEqual(finish(text, shows), expected));
