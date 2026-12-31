import { course, gerti, suniMatoKate } from '@test/helpers/engine';
import { expect, test } from 'vitest';
import { createCourse } from '@/engine/course';
import { standings } from '@/engine/endings';

const saved = (strength: number) => ({ strength, dueAt: 1 });
const count = ({ strong, met }: { strong: number; met: unknown[] }) => `${strong} of ${met.length}`;

test('counts the strong ones of those they have met, weakest first', () => {
  const items = {
    'd-cukraus': saved(5),
    'c-citrinos': saved(8),
    '2d-neturiu-brolio': saved(4),
    'd-pienu': saved(0),
    'w-kate': saved(5),
    'l-suo': saved(5), // A letter
  };
  const all = standings(['nominative', 'genitive', 'instrumental'], course, items);
  expect(all.map((each) => [each.form, count(each)])).toEqual([
    ['instrumental', '0 of 1'],
    ['genitive', '2 of 3'],
    ['nominative', '0 of 0'],
  ]);
  expect(all[1]?.uses.map((each) => [each.use, count(each)])).toEqual([
    ['ne', '0 of 1'],
    ['be', '2 of 2'],
  ]);
});

test('of two that are equally weak, the one with more lines comes first', () => {
  const items = { 'd-pienu': saved(1), 'd-cukraus': saved(1), 'c-citrinos': saved(1) };
  expect(standings(['instrumental', 'genitive'], course, items).map(({ form }) => form)).toEqual([
    'genitive',
    'instrumental',
  ]);
});

test('a table counts for its time, a pair for the accusative, and neither for a use', () => {
  const own = createCourse({ levels: [], items: [gerti, suniMatoKate] });
  expect(standings(['present'], own, { [gerti.id]: saved(5) })).toEqual([
    { form: 'present', met: [gerti], strong: 1, uses: [] },
  ]);
  expect(standings(['accusative'], own, { [suniMatoKate.id]: saved(1) })).toEqual([
    { form: 'accusative', met: [suniMatoKate], strong: 0, uses: [] },
  ]);
});
