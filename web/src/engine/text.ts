/** The ones that an English keyboard doesn't have. */
export const LITHUANIAN_LETTERS = [...'ąčęėįšųūž'];

/** The line without the brackets that mark a drill's answer. */
export const plain = (text: string) => text.replace(/[[\]]/g, '');

/** Lower case, without punctuation or extra spaces, for comparing answers. */
export const normalise = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Normalised, and with č, ė, ų and the like written as c, e, u. */
export const fold = (text: string) => normalise(text).normalize('NFD').replace(/\p{M}/gu, '');

/** The words of a sentence as they appear on tiles. Apostrophes and hyphens stay inside a word. */
export const wordsOf = (text: string) =>
  text
    .replace(/[^\p{L}\p{N}\s’'-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
