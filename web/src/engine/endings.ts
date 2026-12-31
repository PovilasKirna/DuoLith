import type { Course } from '@/app/services';
import type { DrillForm, Progress } from '@/types';
import { isStrong } from './progress';
import { formOf, isTraining, type Training } from './training';

/** How many of the lines that someone has met are strong. */
export type Standing = { met: Training[]; strong: number };
export type UseStanding = Standing & { use: string };
export type FormStanding = Standing & { form: DrillForm; uses: UseStanding[] };

/** How they are doing with each of these forms, and with each of its uses. Weakest first, and last those they haven't met. */
export function standings(
  forms: readonly DrillForm[],
  course: Course,
  items: Progress['items'],
): FormStanding[] {
  const met = course.items.filter((item): item is Training => isTraining(item) && !!items[item.id]);
  const standing = (drills: Standing['met']): Standing => ({
    met: drills,
    strong: drills.filter(({ id }) => isStrong(items, id)).length,
  });
  return forms
    .map((form) => {
      const drills = met.filter((drill) => formOf(drill) === form);
      const uses = new Set(drills.flatMap((drill) => useOf(drill) ?? []));
      return {
        form,
        ...standing(drills),
        uses: [...uses]
          .map((use) => ({ use, ...standing(drills.filter((drill) => useOf(drill) === use)) }))
          .sort(weakestFirst),
      };
    })
    .sort(weakestFirst);
}

/** A table has every person at once, and a pair is about its verb, so they count only for their form. */
const useOf = (line: Training) => (line.kind === 'drill' ? line.use : null);

const share = ({ met, strong }: Standing) => (met.length ? strong / met.length : Number.POSITIVE_INFINITY);

/** Of two that are equally weak, the one with more lines gains more from practice. */
const weakestFirst = (a: Standing, b: Standing) =>
  share(a) === share(b) ? b.met.length - a.met.length : share(a) - share(b);
