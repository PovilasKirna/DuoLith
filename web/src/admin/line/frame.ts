import type { DrillRule } from '@/api/admin';

/* An ending drill as the course has it: a sentence with a gap that names a word and its form, "Kavos be {cukrus:gen}." */

export type Frame = {
  before: string;
  /** In the form that the dictionary has. */
  word: string;
  /** What an adjective belongs to, or nothing. */
  noun: string;
  /** Such as `gen.pl` or `fut.1sg`. */
  form: string;
  isCapital: boolean;
  after: string;
};

const FRAME = /^(.*)\{(\^?)([^:}@]*)(?:@([^:}]*))?:([^}]*)\}(.*)$/;
const OPENS = /[„“"(]$/;
const startsWord = (text: string) => /^[\p{L}\p{N}(„–—]/u.test(text);

/** Null when it isn't written like a drill. */
export function readFrame(text: string): Frame | null {
  const found = FRAME.exec(text);
  if (!found) return null;
  const [, before = '', capital, word = '', noun = '', form = '', after = ''] = found;
  return { before: before.trimEnd(), word, noun, form, isCapital: !!capital, after: after.trimStart() };
}

/** Nobody has to think of the spaces around the gap. */
export function writeFrame({ before, word, noun, form, isCapital, after }: Frame): string {
  const start = before.trim();
  const gap = `{${isCapital ? '^' : ''}${word.trim()}${noun.trim() && `@${noun.trim()}`}:${form}}`;
  const end = after.trim();
  return `${start}${start && !OPENS.test(start) ? ' ' : ''}${gap}${startsWord(end) ? ' ' : ''}${end}`;
}

/** Whether the word in the gap begins a sentence. */
export const startsSentence = (before: string) => !before.trim() || /[.!?…]$/.test(before.trim());

/** What the marks of a gap mean, so that they can't end up in its fields. */
const withoutMarks = (text: string) => text.replace(/[{}@:^]/g, '');
const withoutBraces = (text: string) => text.replace(/[{}]/g, '');

/** Puts what someone typed in one of the parts. The words around the gap keep their colons. */
export function rewritten(frame: Frame, part: 'before' | 'word' | 'noun' | 'after', text: string): Frame {
  if (part === 'word' || part === 'noun') return { ...frame, [part]: withoutMarks(text) };
  const own = withoutBraces(text);
  return part === 'after'
    ? { ...frame, after: own }
    : { ...frame, before: own, isCapital: startsSentence(own) };
}

const CASES = {
  nom: 'Nominative',
  gen: 'Genitive',
  dat: 'Dative',
  acc: 'Accusative',
  ins: 'Instrumental',
  loc: 'Locative',
  voc: 'Vocative',
};
const DEGREES = { more: 'Comparative', most: 'Superlative' };
const TENSES = {
  prs: 'Present',
  pst: 'Past',
  fut: 'Future',
  frq: 'Used to',
  imp: 'Command',
  cnd: 'Would',
};
const PERSONS = { '1sg': 'aš', '2sg': 'tu', '3': 'jis, ji, jie', '1pl': 'mes', '2pl': 'jūs' };
const COMMANDED = ['2sg', '2pl'];

export type FormGroup = { name: string; forms: { code: string; name: string }[] };

const inBothNumbers = (names: Record<string, string>) =>
  Object.entries(names).flatMap(([code, name]) => [
    { code, name: `${name}, singular` },
    { code: `${code}.pl`, name: `${name}, plural` },
  ]);

/** Every form that a gap can have. */
export const FORMS: FormGroup[] = [
  { name: 'Nouns and adjectives', forms: inBothNumbers(CASES) },
  { name: 'Verbs', forms: [{ code: 'inf', name: 'Infinitive' }] },
  ...Object.entries(TENSES).map(([tense, name]) => ({
    name: `Verbs: ${name.toLowerCase()}`,
    forms: Object.entries(PERSONS)
      .filter(([person]) => tense !== 'imp' || COMMANDED.includes(person))
      .map(([person, pronoun]) => ({ code: `${tense}.${person}`, name: `${name}, ${pronoun}` })),
  })),
  { name: 'Comparing', forms: inBothNumbers(DEGREES) },
];

/** Every time that a table can have. Nobody commands themselves, so commands have none. */
export const TIMES = Object.entries(TENSES)
  .filter(([code]) => code !== 'imp')
  .map(([code, name]) => ({ code, name }));
export const timeName = (code: string) => TIMES.find((time) => time.code === code)?.name ?? code;

const startOf = (form: string) => form.split('.')[0] ?? '';

export const fits = (rule: DrillRule, form: string) => rule.forms.includes(startOf(form));

/** The form for a rule: the same one if it fits, or else the nearest that does. */
export function formFor(rule: DrillRule, form: string): string {
  const [start] = rule.forms;
  if (!start || fits(rule, form)) return form;
  const end = form.split('.')[1];
  if (start in TENSES) {
    const person = end && end in PERSONS ? end : '1sg';
    return `${start}.${start === 'imp' && !COMMANDED.includes(person) ? '2sg' : person}`;
  }
  return end === 'pl' && start !== 'inf' ? `${start}.pl` : start;
}

export const needsNoun = (rule: string, form: string) => rule === 'agree' || startOf(form) in DEGREES;

/** The code for a wrong choice, from the name that the rules give it: "genitive plural". */
export const caseOf = (name: string | null) =>
  Object.entries(CASES).find(([, one]) => name?.startsWith(one.toLowerCase()))?.[0];
export const caseName = (code: string) => (CASES as Record<string, string>)[code]?.toLowerCase() ?? code;
/** Only a noun in a case has endings to leave out. After two to nine, the rules have a list of their own. */
export const canLeaveOut = ({ form, noun }: Frame, rule: string) =>
  startOf(form) in CASES && !noun && rule !== 'many';
