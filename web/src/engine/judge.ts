import type { Judge } from '@/app/services';
import type { Drill, Item, Pair, SaidNumber, TalkQuestion, Verdict, Word } from '@/types';
import { fold, normalise, plain } from './text';

const acceptedAnswers = (item: Item) => [
  plain(item.lt),
  ...(item.kind === 'phrase' ? item.alternatives : []),
];

/** Only marks are missing, as in "aciu" for "ačiū". A wrong mark doesn't count: "dieną" is another case of "diena". */
function onlyMissesMarks(typed: string, answer: string) {
  const given = [...normalise(typed)];
  const wanted = [...normalise(answer)];
  return (
    given.length === wanted.length &&
    given.every((letter, i) => letter === wanted[i] || letter === fold(wanted[i] ?? ''))
  );
}

/** The same word up to its ending: at least three letters and half the word are shared from the start. */
function sameStem(given: string, wanted: string) {
  const a = fold(given);
  const b = fold(wanted);
  let shared = 0;
  while (shared < a.length && a[shared] === b[shared]) shared++;
  return shared >= 3 && shared >= Math.max(a.length, b.length) / 2;
}

function wrongEndingNote(typed: string, answer: string): string | undefined {
  const given = normalise(typed).split(' ');
  const wanted = normalise(answer).split(' ');
  if (given.length !== wanted.length) return undefined;
  const wrong = given.map((word, i) => [word, wanted[i] ?? ''] as const).filter(([a, b]) => a !== b);
  if (!wrong.length || !wrong.every(([a, b]) => sameStem(a, b))) return undefined;
  const fixes = wrong.map(([a, b]) => `${a} should be ${b}`).join(', ');
  return `Right word${wrong.length > 1 ? 's' : ''}, wrong ending: ${fixes}.`;
}

export const judge: Judge = {
  lithuanian(text, item, { strict = false, heard = false } = {}) {
    const accepted = heard ? [plain(item.lt)] : acceptedAnswers(item);
    if (accepted.some((answer) => normalise(answer) === normalise(text)))
      return { ok: true, showAnswer: true };

    const almost = strict ? undefined : accepted.find((answer) => onlyMissesMarks(text, answer));
    if (almost) return { ok: true, note: `Right. Watch the letters: ${almost}`, showAnswer: true };

    const note = wrongEndingNote(text, plain(item.lt));
    return { ok: false, ...(note && { note }), showAnswer: true };
  },
  english: (text, item) => ({ ok: normalise(text) === normalise(item.en) }),
};

export type DrillParts = {
  before: string;
  /** The part of the gapped word in front of the gap. Empty when the gap starts the word. */
  stem: string;
  answer: string;
  after: string;
};

/** "Kava be cukr[aus]." is "Kava be ", "cukr", "aus" and ".". */
export function splitDrill(drill: Drill): DrillParts {
  const match = drill.lt.match(/^(.*?)(\S*)\[(.+?)\](.*)$/);
  if (!match) throw new Error(`No [answer] in ${drill.id}`);
  const [, before = '', stem = '', answer = '', after = ''] = match;
  return { before, stem, answer, after };
}

/** Marks a picked letter or ending. A wrong ending is named before the rule, when we know which form it is. */
export function markDrill(drill: Drill, picked: string): Verdict {
  const { stem, answer } = splitDrill(drill);
  const ok = picked === answer;
  const form = drill.options.find((option) => option.text === picked)?.name;
  return {
    ok,
    showAnswer: true,
    note: (ok || !form ? '' : `${stem}${picked} is the ${form}. `) + drill.tip,
  };
}

export function markPicture(word: Word, picked: Word): Verdict {
  return picked.id === word.id ? { ok: true } : { ok: false, note: `${picked.lt} is “${picked.en}”.` };
}

export const markSpelling = (word: Word, built: string): Verdict => ({
  ok: built.normalize() === word.lt.normalize(),
});

export function markMeaning(word: Word, picked: Word): Verdict {
  return picked.id === word.id
    ? { ok: true, showAnswer: true }
    : { ok: false, showAnswer: true, note: `“${picked.en}” is ${picked.lt}.` };
}

/** The tip explains it either way, because half of the guesses are right. */
export const markPair = (pair: Pair, picked: string): Verdict => ({ ok: picked === pair.en, note: pair.tip });

export const markTalk = ({ answer }: TalkQuestion, picked: string): Verdict => ({ ok: picked === answer });

export const markNumber = (number: SaidNumber, picked: string): Verdict => ({
  ok: picked === number.shows,
  note: number.tip ?? undefined,
});
