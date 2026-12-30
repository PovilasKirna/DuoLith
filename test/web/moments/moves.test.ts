import { expect, test } from 'vitest';
import { toKeyframes, viewOf } from '@/moments/moves';

test('frames keep their first look before they start, and their last one after they end', () => {
  expect(
    toKeyframes(
      [
        [100, 'scale(0)', 'ease-in'],
        [300, { opacity: 1 }],
      ],
      400,
    ),
  ).toEqual([
    { transform: 'scale(0)', offset: 0, easing: 'linear' },
    { transform: 'scale(0)', offset: 0.25, easing: 'ease-in' },
    { opacity: 1, offset: 0.75 },
    { opacity: 1, offset: 1 },
  ]);
});

test('the picture fits every screen, with the rest around it', () => {
  expect(viewOf(390, 844)).toEqual({ unit: 1, side: 0, above: 0 });
  expect(viewOf(1280, 422)).toEqual({ unit: 0.5, side: 1085, above: 0 });
  expect(viewOf(195, 844)).toEqual({ unit: 0.5, side: 0, above: 422 });
});
