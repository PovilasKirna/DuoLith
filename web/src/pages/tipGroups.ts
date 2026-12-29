import { splitDrill } from '@/engine/judge';
import type { Drill } from '@/types';

/* The course names the form each drill asks for, such as "genitive plural". Forms of one kind share a heading. */
const headings: [heading: string, form: RegExp][] = [
  ['Nominative', /\bnominative\b/],
  ['Genitive', /\bgenitive\b/],
  ['Dative', /\bdative\b/],
  ['Accusative', /\baccusative\b/],
  ['Instrumental', /\binstrumental\b/],
  ['Locative', /\blocative\b/],
  ['Calling someone', /^calling form$/],
  ['Who does it', /^(aš|tu|jis|ji|mes|jūs)\b/],
  ['Commands', /^(command|let’s)\b/],
  ['Past, present and future', /^(past|present|future|used to)$/],
  ['Comparing', /^(comparing form|most of all|fewer|better|closer|higher)$/],
  ['Masculine, feminine and plural', /\b(masculine|feminine|plural)\b/],
];

export type TipGroup = { heading: string; drills: Drill[] };

/** The form that is right for this drill, such as "genitive", or null when the drill is about a letter. */
function formOf(drill: Drill): string | null {
  const { answer } = splitDrill(drill);
  return drill.options.find((option) => option.text === answer)?.name ?? null;
}

function headingFor(drill: Drill): string {
  const form = formOf(drill);
  if (!form) return 'Letters';
  return headings.find(([, pattern]) => pattern.test(form))?.[0] ?? 'Other forms';
}

/** Groups a topic's drills by what they teach, in the order the lessons bring them. "Other forms" comes last. */
export function groupTips(drills: Drill[]): TipGroup[] {
  const groups: TipGroup[] = [];
  for (const drill of drills) {
    const heading = headingFor(drill);
    const group = groups.find((each) => each.heading === heading);
    if (group) group.drills.push(drill);
    else groups.push({ heading, drills: [drill] });
  }
  return groups.sort((a, b) => Number(a.heading === 'Other forms') - Number(b.heading === 'Other forms'));
}

/** `at` is where the part starts in the tip. */
export type TextPart = { at: number; text: string; lithuanian: boolean };

/**
 * Finds the Lithuanian words in a tip, so that a screen reader changes voice for them. The course doesn't mark them.
 * A word counts when it has a Lithuanian letter, has its meaning in brackets after it, stands either side of
 * "becomes", or is in the drill's own line.
 */
export function splitTip(tip: string, line: string): TextPart[] {
  const inLine = new Set(line.toLowerCase().match(/\p{L}{4,}/gu));
  const words = /\p{L}+(?:’\p{L}+)?/gu;
  const parts: TextPart[] = [];
  let end = 0;
  for (const match of tip.matchAll(words)) {
    const [word] = match;
    const before = tip.slice(0, match.index);
    const after = tip.slice(match.index + word.length);
    const lithuanian =
      /[ąčęėįšųūž]/i.test(word) ||
      after.startsWith(' (') ||
      after.startsWith(' becomes ') ||
      before.endsWith(' becomes ') ||
      inLine.has(word.toLowerCase());
    if (!lithuanian) continue;
    if (match.index > end) parts.push({ at: end, text: tip.slice(end, match.index), lithuanian: false });
    parts.push({ at: match.index, text: word, lithuanian: true });
    end = match.index + word.length;
  }
  if (end < tip.length) parts.push({ at: end, text: tip.slice(end), lithuanian: false });
  return parts;
}
