// @vitest-environment node
import { expect, test } from 'vitest';
import { attemptOf } from '@/engine/attempt';
import type { Step } from '@/types';

test.each<[Step, string]>([
  [{ type: 'typing', itemId: 'a', heard: false }, 'typing'],
  [{ type: 'typing', itemId: 'a', heard: true }, 'dictation'],
  [{ type: 'tapHear', itemId: 'a', tiles: [] }, 'tap-hear'],
  [{ type: 'match', itemIds: ['a'] }, 'match'],
])('names the kind of exercise so that the server takes it', (step, exercise) => {
  expect(attemptOf(step, null)).toEqual({ exercise, given: null });
  expect(exercise).toMatch(/^[a-z]+(-[a-z]+)*$/);
});

test('keeps what was answered as it was, but not what the server would refuse', () => {
  const given = (text: string) => attemptOf({ type: 'typing', itemId: 'a', heard: false }, text).given;
  expect(given('  Ačiū, mama! 🦢 ')).toBe('Ačiū, mama! 🦢');
  expect(given('👩‍👧')).toBe('👩‍👧');
  expect(given('ka\0va\n')).toBe('ka va');
  expect(given(`${' '.repeat(200)}labas`)).toBe('labas');
  expect(given('a'.repeat(300))).toHaveLength(200);
  expect(given(`${'a'.repeat(199)}🦢`)).toBe('a'.repeat(199));
});
