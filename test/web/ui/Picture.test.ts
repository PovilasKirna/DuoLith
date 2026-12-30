import { course } from '@test/helpers/engine';
import { expect, test } from 'vitest';
import art from '@/content/art.json';

test('only people and animals have a face', () => {
  const withFace = Object.entries(art).flatMap(([id, drawing]) =>
    drawing.includes('class="ey"') ? [course.item(id).en] : [],
  );
  expect(withFace.sort()).toMatchInlineSnapshot(`
    [
      "Christmas",
      "aquarium",
      "brother",
      "cat",
      "cook (a man)",
      "cow",
      "dad",
      "doctor (a woman)",
      "dog",
      "fish",
      "grandma",
      "grandpa",
      "hamster",
      "hedgehog",
      "hen",
      "horse",
      "mask",
      "mum",
      "parrot",
      "pig",
      "rabbit",
      "sister",
      "squirrel",
      "stork",
      "tortoise",
      "toy",
      "winter",
    ]
  `);
});
