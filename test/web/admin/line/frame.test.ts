import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import {
  FORMS,
  type Frame,
  fits,
  formFor,
  readFrame,
  rewritten,
  startsSentence,
  writeFrame,
} from '@/admin/line/frame';
import type { DrillRule } from '@/api/admin';

const GOLDEN = 'api/tests/Gandrius.Domain.Tests/Grammar/Golden/drills.json';
const inCourse: { frame: string }[] = JSON.parse(readFileSync(GOLDEN, 'utf8'));

test('every drill of the course can be read, and is written the same way again', () => {
  const written = inCourse.map(({ frame }) => {
    const read = readFrame(frame);
    return read && writeFrame(read);
  });
  expect(written).toEqual(inCourse.map(({ frame }) => frame));
});

test('every form of the course can be chosen', () => {
  const codes = new Set(FORMS.flatMap(({ forms }) => forms.map(({ code }) => code)));
  const missing = inCourse
    .map(({ frame }) => readFrame(frame)?.form ?? frame)
    .filter((form) => !codes.has(form));
  expect(missing).toEqual([]);
});

const FRAME: Frame = {
  before: 'Kava be',
  word: 'cukrus',
  noun: '',
  form: 'gen',
  isCapital: false,
  after: '.',
};

test('the spaces around the gap come by themselves', () => {
  expect(writeFrame(FRAME)).toBe('Kava be {cukrus:gen}.');
  expect(writeFrame({ ...FRAME, before: ' Kava be ', after: ' ir pieno.' })).toBe(
    'Kava be {cukrus:gen} ir pieno.',
  );
  expect(writeFrame({ ...FRAME, before: 'Sako: „', after: '“.' })).toBe('Sako: „{cukrus:gen}“.');
  expect(writeFrame({ ...FRAME, before: '', word: '' })).toBe('{:gen}.');
  expect(readFrame('Kava be cukraus.')).toBeNull();
});

test('a word at the start of a sentence gets a capital', () => {
  expect(['', 'Labas! ', 'Kava be', 'Taip,'].map(startsSentence)).toEqual([true, true, false, false]);
});

test('only the word in the gap loses the marks of a gap', () => {
  expect(rewritten(FRAME, 'before', 'Sako: {„').before).toBe('Sako: „');
  expect(rewritten(FRAME, 'after', '. Yra: @{ne}').after).toBe('. Yra: @ne');
  expect(rewritten(FRAME, 'word', '{^cuk@rus:gen}').word).toBe('cukrusgen');
});

test('a rule brings its form along', () => {
  const rule = (...forms: string[]): DrillRule => ({ name: 'be', reason: '', forms });
  expect(formFor(rule('gen'), 'acc.pl')).toBe('gen.pl');
  expect(formFor(rule('fut'), 'pst.1pl')).toBe('fut.1pl');
  expect(formFor(rule('fut'), 'gen')).toBe('fut.1sg');
  expect(formFor(rule('imp'), 'prs.3')).toBe('imp.2sg');
  expect(formFor(rule('inf'), 'gen.pl')).toBe('inf');
  expect(formFor(rule('prs', 'pst', 'fut'), 'pst.3')).toBe('pst.3');
  expect(fits(rule('gen'), 'gen.pl')).toBe(true);
});
