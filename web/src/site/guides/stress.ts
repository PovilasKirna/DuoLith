import type { CaseForms } from '@/app/services';
import type { ItemId, Word } from '@/types';

/* Which part of a word is louder. A test compares every word here with the stress marks in UniMorph. */

/** The cases in this order, each with its syllables. The louder one has capitals, as in the course: "ka-VA". */
type Forms = [string, string, string, string, string, string, string];

export const CASES = [
  'nominative',
  'genitive',
  'dative',
  'accusative',
  'instrumental',
  'locative',
  'vocative',
] satisfies (keyof CaseForms)[];

type Pattern = { itemId: ItemId; about: string; one: Forms; many: Forms };

/** One word for each of the four patterns, in the order of their numbers in a dictionary. */
export const PATTERNS: Pattern[] = [
  {
    itemId: 'w-brolis',
    about: 'It never moves.',
    one: ['BRO-lis', 'BRO-lio', 'BRO-liui', 'BRO-lį', 'BRO-liu', 'BRO-ly-je', 'BRO-li'],
    many: ['BRO-liai', 'BRO-lių', 'BRO-liams', 'BRO-lius', 'BRO-liais', 'BRO-liuo-se', 'BRO-liai'],
  },
  {
    itemId: '1w-ranka',
    about: 'It’s on the ending in only three forms.',
    one: ['ran-KA', 'RAN-kos', 'RAN-kai', 'RAN-ką', 'ran-KA', 'RAN-ko-je', 'RAN-ka'],
    many: ['RAN-kos', 'RAN-kų', 'RAN-koms', 'ran-KAS', 'RAN-ko-mis', 'RAN-ko-se', 'RAN-kos'],
  },
  {
    itemId: '1w-galva',
    about: 'It’s on the ending in half of the forms.',
    one: ['gal-VA', 'gal-VOS', 'GAL-vai', 'GAL-vą', 'GAL-va', 'gal-vo-JE', 'GAL-va'],
    many: ['GAL-vos', 'gal-VŲ', 'gal-VOMS', 'GAL-vas', 'gal-vo-MIS', 'gal-vo-SE', 'GAL-vos'],
  },
  {
    itemId: 'w-kate',
    about: 'It’s on the ending in most forms.',
    one: ['ka-TĖ', 'ka-TĖS', 'KA-tei', 'KA-tę', 'ka-TE', 'ka-tė-JE', 'KA-te'],
    many: ['KA-tės', 'ka-ČIŲ', 'ka-TĖMS', 'ka-TES', 'ka-tė-MIS', 'ka-tė-SE', 'KA-tės'],
  },
];

/** "ka-VA" as the word of a lesson has it. */
export function said(text: string): Pick<Word, 'lt' | 'syllables'> {
  const parts = text.split('-');
  const lower = parts.map((part) => part.toLowerCase());
  return {
    lt: lower.join(''),
    syllables: { parts: lower, louder: parts.findIndex((part) => part !== part.toLowerCase()) },
  };
}
