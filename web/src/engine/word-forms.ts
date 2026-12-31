import type { CaseForms, WordForms } from '@/app/services';
import { plain } from './text';

const cases = [
  'nominative',
  'genitive',
  'dative',
  'accusative',
  'instrumental',
  'locative',
  'vocative',
] as const satisfies (keyof CaseForms)[];

export type Ending = { stem: string; ending: string };
export type FormRow = { of: keyof CaseForms; one: Ending | null; many: Ending | null };

const formsIn = ({ one, many }: WordForms) =>
  [one, many].flatMap((forms) => (forms ? cases.map((of) => forms[of]) : []));

/** The start that all forms have in common: "kat" of katė, but only "ka" of katė and kačių. */
function stemOf(forms: string[]): string {
  const [first = '', ...rest] = forms;
  let length = first.length;
  for (const form of rest) while (!form.startsWith(first.slice(0, length))) length--;
  return first.slice(0, length);
}

/** Every case in the order of the course, with the part that changes apart. */
export function formRows(forms: WordForms): FormRow[] {
  const stem = stemOf(formsIn(forms));
  const split = (form: string | undefined) => (form ? { stem, ending: form.slice(stem.length) } : null);
  return cases.map((of) => ({ of, one: split(forms.one?.[of]), many: split(forms.many?.[of]) }));
}

/** A line cut around the ending of the word in it. Null for a word without forms, or when the line has changed since. */
export function endingIn(
  line: string,
  form: string,
  forms: WordForms[],
): (Ending & { before: string; after: string }) | null {
  const all = forms.map(formsIn).find((each) => each.some((one) => one.toLowerCase() === form));
  const words = form.split(' ').join('\\P{L}+');
  const text = plain(line);
  const found = new RegExp(`(?<!\\p{L})${words}(?!\\p{L})`, 'iu').exec(text);
  if (!all || !found) return null;
  const stem = stemOf(all).length;
  return {
    before: text.slice(0, found.index),
    stem: found[0].slice(0, stem),
    ending: found[0].slice(stem),
    after: text.slice(found.index + found[0].length),
  };
}
