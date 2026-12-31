import type { Drill, DrillForm, Item, Table, Verdict } from '@/types';
import { type Random, shuffle } from './random';

/** Who each of the forms in a table is for. */
export const PERSONS = ['aš', 'tu', 'jis, ji', 'mes', 'jūs'];

const WHEN: Partial<Record<DrillForm, string>> = {
  present: 'Now',
  past: 'Past',
  future: 'Future',
  habit: 'Used to',
  would: 'Would',
};
/** The heading of the forms. */
export const whenOf = ({ form }: Table) => WHEN[form];

const GAPS = 3;

/** Lines that are asked like a drill: they train a form, and don't say anything new. */
export const isTraining = (item: Item): item is Drill | Table =>
  item.kind === 'drill' || item.kind === 'table';

/** Which forms are missing, from the top, and the tiles for them with one that has no place. */
export function tableGaps({ forms, decoys }: Table, random: Random): { gaps: number[]; tiles: string[] } {
  const gaps = shuffle([...forms.keys()], random)
    .slice(0, GAPS)
    .sort((a, b) => a - b);
  const wrong = shuffle(decoys, random).slice(0, 1);
  return { gaps, tiles: shuffle([...gaps.flatMap((at) => forms[at] ?? []), ...wrong], random) };
}

/**
 * What all forms begin with, so that each has an ending: ger-iu, ger-i, ger-ia. Empty when they have less than two
 * letters in common, as in "esu" and "yra".
 */
export function stemOf(forms: string[]): string {
  const [first = ''] = forms;
  const longest = Math.min(...forms.map((form) => form.length)) - 1;
  let length = 0;
  while (length < longest && forms.every((form) => form[length] === first[length])) length++;
  return length > 1 ? first.slice(0, length) : '';
}

/** Marks the forms that they put in the gaps, and says what belongs there. */
export function markTable({ forms }: Table, gaps: number[], given: string[]): Verdict {
  const stem = stemOf(forms);
  const right = gaps.map((at) => ({ who: PERSONS[at]?.split(',')[0] ?? '', form: forms[at] ?? '' }));
  const parts = right.map(({ who, form }, i) =>
    stem ? `${who}${i ? '' : ' ends'} in -${form.slice(stem.length)}` : `${who} ${form}`,
  );
  const last = parts.pop();
  return {
    ok: right.every(({ form }, i) => form === given[i]),
    note: `${parts.join(', ')} and ${last}.`,
  };
}
