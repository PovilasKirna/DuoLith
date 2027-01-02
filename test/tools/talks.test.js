const assert = require('node:assert/strict');
const test = require('node:test');
const talk = require('../../tools/talks.js');

const TALK = {
  Translation: 'At the café',
  People: [
    { Name: 'The waiter', Voice: 'zilvinas' },
    { Name: 'Ona', Voice: 'rima' },
  ],
  Turns: [
    { Who: 'The waiter', Phrase: 'Su pienu ar be pieno?', Translation: 'With milk or without milk?' },
    { Who: 'Ona', Phrase: 'Be pieno, prašau.', Translation: 'Without milk, please.' },
    { Who: 'The waiter', Phrase: 'Gerai.', Translation: 'All right.' },
  ],
  Questions: [
    { Question: 'What does Ona want?', Answer: 'Tea', Wrong: ['Milk', 'Coffee'] },
    { 'Reply to': 1, Wrong: ['Štai jūsų sąskaita.', 'Ko norėtumėte?'] },
    { 'Reply to': 2, Wrong: ['Labas.', 'Ačiū.'] },
  ],
};

// The same as in api/tests/Gandrius.Domain.Tests/Course/TalkTests.cs.
test('a reply is asked for by name, and the right one is the next line', () => {
  assert.deepEqual(
    talk(TALK).questions.map(({ question, answer, replyTo }) => [question, answer, replyTo]),
    [
      ['What does Ona want?', 'Tea', null],
      ['What does Ona say?', 'Be pieno, prašau.', 1],
      ['What does the waiter say?', 'Gerai.', 2],
    ],
  );
});

test('nobody can reply to the last line', () => {
  assert.throws(() => talk({ ...TALK, Questions: [{ 'Reply to': 3, Wrong: [] }] }), /after line 3/);
});
