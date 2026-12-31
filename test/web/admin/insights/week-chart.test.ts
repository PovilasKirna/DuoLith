import { expect, test } from 'vitest';
import { roundTop } from '@/admin/insights/WeekChart';

test.each([
  [0, 4],
  [4, 4],
  [5, 10],
  [11, 20],
  [47, 50],
  [51, 100],
  [101, 200],
  [450, 500],
  [1001, 2000],
])('a chart up to %i ends at %i', (most, top) => expect(roundTop(most)).toBe(top));
