/** A number from 0 up to 1, like Math.random. Passed in so that tests can repeat a lesson exactly. */
export type Random = () => number;

export function shuffle<T>(list: readonly T[], random: Random): T[] {
  const left = [...list];
  const shuffled: T[] = [];
  while (left.length) shuffled.push(...left.splice(Math.floor(random() * left.length), 1));
  return shuffled;
}
