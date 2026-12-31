import type { CaseForms, WordForms } from '@/app/services';

/** From the seven forms in the order of the course, with spaces between. */
function cases(forms: string): CaseForms {
  const [
    nominative = '',
    genitive = '',
    dative = '',
    accusative = '',
    instrumental = '',
    locative = '',
    vocative = '',
  ] = forms.split(' ');
  return { nominative, genitive, dative, accusative, instrumental, locative, vocative };
}

export const kate: WordForms = {
  gender: 'feminine',
  one: cases('katė katės katei katę kate katėje kate'),
  many: cases('katės kačių katėms kates katėmis katėse katės'),
};
export const senas: WordForms[] = [
  {
    gender: 'masculine',
    one: cases('senas seno senam seną senu sename senas'),
    many: cases('seni senų seniems senus senais senuose seni'),
  },
  {
    gender: 'feminine',
    one: cases('sena senos senai seną sena senoje sena'),
    many: cases('senos senų senoms senas senomis senose senos'),
  },
];
