import type { Drill } from '@/types';

/* How a drill line is taken apart and explained. The lesson engine has the same helpers; replace this file with them. */

/** The line as a reader sees it, without the brackets round the answer. */
export const plain = (lt: string) => lt.replace(/[[\]]/g, '');

export type DrillParts = { before: string; stem: string; answer: string; after: string };

/** "Kava be cukr[aus]." becomes "Kava be ", "cukr", "aus" and ".". */
export function drillParts(lt: string): DrillParts {
  const [, before = '', stem = '', answer = '', after = ''] = /^(.*?)(\S*)\[(.+?)\](.*)$/.exec(lt) ?? [];
  return { before, stem, answer, after };
}

export function drillTitle(drill: Drill): string {
  const { stem, after } = drillParts(drill.lt);
  if (drill.options.every((option) => !option.name)) return 'Choose the letter';
  if (/^\p{L}/u.test(after)) return 'Choose the beginning';
  return stem ? 'Choose the ending' : 'Choose the word';
}

/** Why the answer is what it is. After a wrong pick it first says what was picked. */
export function drillNote(drill: Drill, picked: string): string {
  const { stem, answer } = drillParts(drill.lt);
  const name = drill.options.find((option) => option.text === picked)?.name;
  return picked === answer || !name ? drill.tip : `${stem}${picked} is the ${name}. ${drill.tip}`;
}
