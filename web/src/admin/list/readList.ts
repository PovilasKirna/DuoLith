import type { WrittenLine } from '@/api/admin';
import { readFrame, startsSentence, writeFrame } from '../line/frame';
import type { Place } from '../line/places';
import { MAX_LENGTH, MOST_TEXTS, replaceIn } from '../line/written';

/* Many lines as one text, the way someone writes them down or an AI makes them:

   Lesson 1
   brolis = brother
     syllables: BRO-lis
   Turiu {brolis:acc}. = I have a brother.
     rule: turėti */

/** As many as the server takes at once. */
export const MOST_LINES = 200;

export type ReadLine = {
  /** Which one it is in the text, from 1. */
  number: number;
  text: string;
  place: Place;
} & ({ line: WrittenLine; why?: undefined } | { line: null; why: string });

const HEADING = /^#*\s*(lesson|practice)\s+(\d+)\s*:?$/i;
const EXTRA = /^(also|wrong tiles|syllables|rule|avoid)\s*:\s*(.*)$/i;
/** These have several values with a comma between them. */
const LISTS = ['wrong tiles', 'avoid'];
const BULLET = /^[-*•]\s+/;
const ENDS_SENTENCE = /[.?!…][”“"')]*$/;

type Draft = {
  number: number;
  text: string;
  place: Place;
  extras: { name: string; value: string }[];
  /** For a line that isn't one, such as a heading of a lesson that isn't there. */
  why?: string;
};

/**
 * @param first Where the lines before the first heading go.
 * @param lessons How many the topic has.
 */
export function readList(text: string, first: Place, lessons: number): ReadLine[] {
  const drafts: Draft[] = [];
  let place = first;
  for (const [at, whole] of text.split(/\r?\n/).entries()) {
    const own = whole.trim().replace(BULLET, '');
    if (!own) continue;
    const start = { number: at + 1, text: own, place, extras: [] };
    const heading = HEADING.exec(own);
    const extra = EXTRA.exec(own);
    if (heading) {
      const lesson = Number(heading[2]);
      const isThere = lesson >= 1 && lesson <= lessons;
      if (isThere) place = { lesson, isPractice: heading[1]?.toLowerCase() === 'practice' };
      else drafts.push({ ...start, why: `This topic has no lesson ${lesson}.` });
    } else if (extra) {
      const above = drafts.at(-1);
      if (above) above.extras.push({ name: extra[1]?.toLowerCase() ?? '', value: extra[2]?.trim() ?? '' });
      else drafts.push({ ...start, why: 'There’s no line above it that it belongs to.' });
    } else drafts.push(start);
  }
  return drafts.map(({ extras, why, ...start }) => {
    const read = why ?? lineOf(start.text, start.place, extras);
    return typeof read === 'string' ? { ...start, line: null, why: read } : { ...start, line: read };
  });
}

/** The two languages. Two columns from a spreadsheet have a tab between them. */
function splitLine(text: string) {
  const at = text.search(text.includes('\t') ? /\t/ : /=/);
  return at < 0 ? null : { lt: text.slice(0, at).trim(), en: text.slice(at + 1).trim() };
}

/** @returns Why it can't be read, when it can't. */
function lineOf(text: string, { isPractice }: Place, extras: Draft['extras']): WrittenLine | string {
  const { lt, en } = splitLine(text) ?? {};
  if (!lt || !en) return 'It needs the Lithuanian, then “=”, then the English.';
  if (en.includes('\t')) return 'It has more than two columns.';
  const values = (name: string) => extras.filter((extra) => extra.name === name).map(({ value }) => value);
  const inParts = (name: string) =>
    values(name).flatMap((value) => value.split(',').flatMap((part) => part.trim() || []));
  const texts = extras.flatMap(({ name, value }) => (LISTS.includes(name) ? value.split(',') : [value]));
  const isTooLong = [lt, en, ...texts].some((each) => each.trim().length > MAX_LENGTH);
  if (isTooLong) return `It’s longer than ${MAX_LENGTH} letters.`;
  const empty = extras.find(({ value }) => !value);
  if (empty) return `There’s nothing after “${empty.name}:”.`;

  if (/[{}]/.test(lt)) {
    const frame = readFrame(lt);
    if (!frame?.word || !frame.form) return 'Its gap has to look like this: {brolis:acc}.';
    const [rule, ...others] = values('rule');
    return (
      misplaced(extras, 'An ending drill', ['rule', 'avoid']) ??
      (isPractice ? ONLY_PHRASES : undefined) ??
      (rule && !others.length
        ? {
            ...{ kind: 'frame', en, rule, avoid: inParts('avoid') },
            // Nobody has to know the mark for a capital.
            frame: writeFrame({ ...frame, isCapital: frame.isCapital || startsSentence(frame.before) }),
          }
        : 'It needs one rule under it, such as “rule: turėti”.')
    );
  }
  if (ENDS_SENTENCE.test(lt)) {
    const [alternatives, decoys] = [values('also'), inParts('wrong tiles')];
    return (
      misplaced(extras, 'A phrase', ['also', 'wrong tiles']) ??
      (Math.max(alternatives.length, decoys.length) > MOST_TEXTS
        ? `It has more than ${MOST_TEXTS} answers or wrong tiles.`
        : { kind: 'phrase', lt, en, alternatives, decoys })
    );
  }
  const [syllables = null, ...others] = values('syllables');
  return (
    misplaced(extras, 'A word', ['syllables']) ??
    (isPractice ? ONLY_PHRASES : undefined) ??
    (others.length ? 'It has its syllables twice.' : { kind: 'word', lt, en, syllables })
  );
}

const ONLY_PHRASES = 'Only phrases go into Practice. They end with “.”, “?” or “!”.';

function misplaced(extras: Draft['extras'], what: string, allowed: string[]): string | undefined {
  const wrong = extras.find(({ name }) => !allowed.includes(name));
  return wrong && `${what} can’t have “${wrong.name}:”.`;
}

/** Changes one Lithuanian word everywhere in the text, and leaves the English alone. */
export const replaceInList = (text: string, wrong: string, right: string) =>
  text
    .split('\n')
    .map((whole) => {
      if (/^(also|wrong tiles)\s*:/i.test(whole.trim().replace(BULLET, '')))
        return replaceIn(whole, wrong, right);
      const at = whole.search(whole.includes('\t') ? /\t/ : /=/);
      return at < 0 ? whole : replaceIn(whole.slice(0, at), wrong, right) + whole.slice(at);
    })
    .join('\n');
