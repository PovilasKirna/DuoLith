import type { DrillForm } from '@/types';

/** What learners read about each form. */
export type FormName = {
  name: string;
  /** Completes "Practise …". */
  practise: string;
  /** A typical ending, for the tile. Most forms have several. */
  ending: string;
  /** The Lithuanian name, as in a schoolbook. */
  lt: string;
  /** The question that a case answers, or when to use a form of a verb. */
  hint: { text: string; lang: 'lt' | 'en' } | null;
  about: string;
};

const asks = (text: string) => ({ text, lang: 'lt' }) as const;
const means = (text: string) => ({ text, lang: 'en' }) as const;

const caseNames = {
  nominative: {
    name: 'Nominative',
    practise: 'the nominative',
    ending: '-as',
    lt: 'vardininkas',
    hint: asks('kas?'),
    about: 'Who or what the sentence is about.',
  },
  genitive: {
    name: 'Genitive',
    practise: 'the genitive',
    ending: '-os',
    lt: 'kilmininkas',
    hint: asks('ko?'),
    about: 'What is missing, how much there is, and whose it is.',
  },
  dative: {
    name: 'Dative',
    practise: 'the dative',
    ending: '-ui',
    lt: 'naudininkas',
    hint: asks('kam?'),
    about: 'Who something is for, and who feels or needs it.',
  },
  accusative: {
    name: 'Accusative',
    practise: 'the accusative',
    ending: '-ą',
    lt: 'galininkas',
    hint: asks('ką?'),
    about: 'What you have, see or do something to, and when it happens.',
  },
  instrumental: {
    name: 'Instrumental',
    practise: 'the instrumental',
    ending: '-u',
    lt: 'įnagininkas',
    hint: asks('kuo?'),
    about: 'What you use, how you travel, and who is with you.',
  },
  locative: {
    name: 'Locative',
    practise: 'the locative',
    ending: '-oje',
    lt: 'vietininkas',
    hint: asks('kur?'),
    about: 'Where something is.',
  },
  vocative: {
    name: 'Calling form',
    practise: 'the calling form',
    ending: '-e',
    lt: 'šauksmininkas',
    hint: null,
    about: 'What a name turns into when you call someone.',
  },
} satisfies Partial<Record<DrillForm, FormName>>;

const verbNames = {
  present: {
    name: 'Present',
    practise: 'the present',
    ending: '-a',
    lt: 'esamasis laikas',
    hint: means('now'),
    about: 'What happens now, or again and again.',
  },
  past: {
    name: 'Past',
    practise: 'the past',
    ending: '-o',
    lt: 'būtasis kartinis laikas',
    hint: means('yesterday'),
    about: 'What happened.',
  },
  future: {
    name: 'Future',
    practise: 'the future',
    ending: '-s',
    lt: 'būsimasis laikas',
    hint: means('tomorrow'),
    about: 'What will happen.',
  },
  habit: {
    name: 'Used to',
    practise: '“used to”',
    ending: '-davo',
    lt: 'būtasis dažninis laikas',
    hint: means('often, before'),
    about: 'What used to happen again and again.',
  },
  command: {
    name: 'Command',
    practise: 'commands',
    ending: '-k',
    lt: 'liepiamoji nuosaka',
    hint: means('do it'),
    about: 'What you tell someone to do.',
  },
  would: {
    name: 'Would',
    practise: '“would”',
    ending: '-tų',
    lt: 'tariamoji nuosaka',
    hint: means('if'),
    about: 'What would happen, and asking politely.',
  },
} satisfies Partial<Record<DrillForm, FormName>>;

export const formNames: Record<DrillForm, FormName> = { ...caseNames, ...verbNames };
export const caseForms = Object.keys(caseNames) as DrillForm[];
export const verbForms = Object.keys(verbNames) as DrillForm[];

export const isDrillForm = (name: string): name is DrillForm => Object.hasOwn(formNames, name);

/** What learners read about why a form is needed. For a word, the word itself with what it means. */
export type UseName = { lt?: string; en: string };

/** By the use that the API gives with a drill. `course.spec.ts` checks that none is missing. */
export const useNames: Record<string, UseName> = {
  // Words that need a case after them
  ant: { lt: 'ant', en: 'on' },
  apie: { lt: 'apie', en: 'about' },
  be: { lt: 'be', en: 'without' },
  iki: { lt: 'iki', en: 'until, up to' },
  iš: { lt: 'iš', en: 'from' },
  nuo: { lt: 'nuo', en: 'from, since' },
  pas: { lt: 'pas', en: 'to or at someone’s place' },
  per: { lt: 'per', en: 'during, through, across' },
  po: { lt: 'po', en: 'after' },
  prie: { lt: 'prie', en: 'by, next to' },
  prieš: { lt: 'prieš', en: 'before, in front of' },
  pro: { lt: 'pro', en: 'past, through' },
  su: { lt: 'su', en: 'with' },
  tarp: { lt: 'tarp', en: 'between' },
  už: { lt: 'už', en: 'behind' },
  virš: { lt: 'virš', en: 'above' },
  į: { lt: 'į', en: 'to, into' },
  yra: { lt: 'yra', en: 'there is' },

  // What the sentence says
  aches: { en: 'What hurts' },
  agree: { en: 'Words that describe it' },
  calling: { en: 'Calling someone' },
  date: { en: 'The month in a date' },
  feels: { en: 'Who likes it, needs it or is in pain' },
  interest: { en: 'What interests you' },
  job: { en: 'What someone is or becomes' },
  likes: { en: 'What you like' },
  long: { en: 'How long it lasts' },
  lots: { en: 'After “how many”, “many”, and ten, twenty or thirty' },
  many: { en: 'After two to nine' },
  ne: { en: 'Saying no' },
  object: { en: 'What you have, see or do' },
  path: { en: 'The way you go' },
  to: { en: 'Who you help, phone or give to' },
  tool: { en: 'What you use' },
  transport: { en: 'How you travel' },
  when: { en: 'When it happens' },
  where: { en: 'Where something is' },
  whose: { en: 'Whose it is' },
  wish: { en: 'Wanting, needing, waiting' },

  // Who does it
  '1sg': { lt: 'aš', en: 'I' },
  '2sg': { lt: 'tu', en: 'you' },
  '3': { lt: 'jis, ji, jie', en: 'he, she, they' },
  '1pl': { lt: 'mes', en: 'we' },
  '2pl': { lt: 'jūs', en: 'you, for several people or politely' },
};
