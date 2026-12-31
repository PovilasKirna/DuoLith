import type { Course } from '@/app/services';
import type { Drill, DrillForm, Progress } from '@/types';
import { isStrong } from './progress';

/** How many of the lines that someone has met are strong. */
export type Standing = { met: Drill[]; strong: number };
export type UseStanding = Standing & { use: string };
export type FormStanding = Standing & { form: DrillForm; uses: UseStanding[] };

/** How they are doing with each of these forms, and with each of its uses. Weakest first, and last those they haven't met. */
export function standings(
  forms: readonly DrillForm[],
  course: Course,
  items: Progress['items'],
): FormStanding[] {
  const met = course.items.filter((item): item is Drill => item.kind === 'drill' && !!items[item.id]);
  const standing = (drills: Drill[]): Standing => ({
    met: drills,
    strong: drills.filter(({ id }) => isStrong(items, id)).length,
  });
  return forms
    .map((form) => {
      const drills = met.filter((drill) => drill.form === form);
      const uses = new Set(drills.flatMap(({ use }) => use ?? []));
      return {
        form,
        ...standing(drills),
        uses: [...uses]
          .map((use) => ({ use, ...standing(drills.filter((drill) => drill.use === use)) }))
          .sort(weakestFirst),
      };
    })
    .sort(weakestFirst);
}

const share = ({ met, strong }: Standing) => (met.length ? strong / met.length : Number.POSITIVE_INFINITY);

/** Of two that are equally weak, the one with more lines gains more from practice. */
const weakestFirst = (a: Standing, b: Standing) =>
  share(a) === share(b) ? b.met.length - a.met.length : share(a) - share(b);
