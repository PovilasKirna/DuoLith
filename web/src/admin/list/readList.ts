import type { AdminLine, WrittenLine } from '@/api/admin';
import { readFrame, startsSentence, TIMES, writeFrame } from '../line/frame';
import type { Place } from '../line/places';
import { MAX_LENGTH, MOST_TEXTS, replaceIn } from '../line/written';
import { type Extra, isOfTalk, readTalkHeading, readTalkLine, talkOf } from './readTalk';

/* Many lines as one text, the way someone writes them down or an AI makes them:

   Lesson 1
   brolis = brother
     syllables: BRO-lis
   Turiu {brolis:acc}. = I have a brother.
     rule: turėti
   Pusė keturių. = Half past three.
     shows: 3:30

   `readTalk.ts` has what a talk looks like. */

/** As many as the server takes at once. */
export const MOST_LINES = 200;

export type ReadLine = {
  /** Which one it is in the text, from 1. */
  number: number;
  text: string;
  place: Place;
} & ({ line: WrittenLine; why?: undefined } | { line: null; why: string });

const HEADING = /^#*\s*(lesson|practice)\s+(\d+)\s*:?$/i;
const EXTRA = /^(also|wrong tiles|syllables|rule|avoid|shows|time|who|whom)\s*:\s*(.*)$/i;
/** These have several values with a comma between them. */
const LISTS = ['wrong tiles', 'avoid'];
const ONCE = ['syllables', 'rule', 'shows', 'time', 'who', 'whom'];
const BULLET = /^[-*•]\s+/;
const ENDS_SENTENCE = /[.?!…][”“"')]*$/;

type Picture = Pick<AdminLine, 'id' | 'lt'>;

type Draft = {
  number: number;
  text: string;
  place: Place;
  extras: Extra[];
  /** What it's called, when it's a talk. Then `extras` are all the lines under it. */
  talk?: string;
  /** For a line that isn't one, such as a heading of a lesson that isn't there. */
  why?: string;
};

/**
 * @param first Where the lines before the first heading go.
 * @param lessons How many the topic has.
 * @param pictures The words that have one, for pairs.
 */
export function readList(text: string, first: Place, lessons: number, pictures: Picture[]): ReadLine[] {
  const drafts: Draft[] = [];
  let place = first;
  /** The talk that the next lines can belong to. */
  let talk: Draft | null = null;
  let isAfterGap = false;
  for (const [at, whole] of text.split(/\r?\n/).entries()) {
    const own = whole.trim().replace(BULLET, '');
    if (!own) {
      isAfterGap = true;
      continue;
    }
    const start = { number: at + 1, text: own, place, extras: [] };
    const heading = HEADING.exec(own);
    const extra = EXTRA.exec(own);
    const called = readTalkHeading(own);
    const ofTalk = talk && readTalkLine(own);
    if (called) {
      talk = { ...start, talk: called };
      isAfterGap = false;
      drafts.push(talk);
    } else if (heading) {
      talk = null;
      const lesson = Number(heading[2]);
      const isThere = lesson >= 1 && lesson <= lessons;
      if (isThere) place = { lesson, isPractice: heading[1]?.toLowerCase() === 'practice' };
      else drafts.push({ ...start, why: `This topic has no lesson ${lesson}.` });
    } else if (talk && ofTalk && (!isAfterGap || isOfTalk(ofTalk, talk.extras))) {
      talk.extras.push(ofTalk);
      isAfterGap = false;
    } else if (extra) {
      const above = drafts.at(-1);
      if (above) above.extras.push({ name: extra[1]?.toLowerCase() ?? '', value: extra[2]?.trim() ?? '' });
      else drafts.push({ ...start, why: 'There’s no line above it that it belongs to.' });
    } else {
      talk = null;
      drafts.push(start);
    }
  }
  return drafts.map(({ extras, why, talk, ...start }) => {
    const readTalk = (called: string) => (start.place.isPractice ? talkOf(called, extras) : ONLY_PRACTICE);
    const read = why ?? (talk ? readTalk(talk) : lineOf(start.text, start.place, extras, pictures));
    return typeof read === 'string' ? { ...start, line: null, why: read } : { ...start, line: read };
  });
}

/** The two languages. Two columns from a spreadsheet have a tab between them. */
function splitLine(text: string) {
  const at = text.search(text.includes('\t') ? /\t/ : /=/);
  return at < 0 ? null : { lt: text.slice(0, at).trim(), en: text.slice(at + 1).trim() };
}

/** @returns Why it can't be read, when it can't. */
function lineOf(
  text: string,
  { isPractice }: Place,
  extras: Draft['extras'],
  pictures: Picture[],
): WrittenLine | string {
  const { lt, en } = splitLine(text) ?? {};
  if (!lt || !en) return 'It needs the Lithuanian, then “=”, then the English.';
  if (en.includes('\t')) return 'It has more than two columns.';
  const nameAt = (name: string) => extras.findIndex((extra) => extra.name === name);
  const values = (name: string) => extras.filter((extra) => extra.name === name).map(({ value }) => value);
  const inParts = (name: string) =>
    values(name).flatMap((value) => value.split(',').flatMap((part) => part.trim() || []));
  const texts = extras.flatMap(({ name, value }) => (LISTS.includes(name) ? value.split(',') : [value]));
  const isTooLong = [lt, en, ...texts].some((each) => each.trim().length > MAX_LENGTH);
  if (isTooLong) return `It’s longer than ${MAX_LENGTH} letters.`;
  const empty = extras.find(({ value }) => !value);
  if (empty) return `There’s nothing after “${empty.name}:”.`;

  const twice = extras.find(({ name }, at) => ONCE.includes(name) && at !== nameAt(name));
  if (twice) return `It has “${twice.name}:” twice.`;

  const [rule] = values('rule');
  const [syllables = null] = values('syllables');
  const [shows] = values('shows');
  const [time] = values('time');
  const notSentence = isPractice ? ONLY_PHRASES : undefined;
  if (shows)
    return (
      misplaced(extras, 'A price, a time or a number', ['shows']) ??
      notSentence ?? { kind: 'number', lt, en, shows }
    );
  if (time) {
    const form = TIMES.find(({ name }) => name.toLowerCase() === time.toLowerCase())?.code;
    return (
      misplaced(extras, 'A table', ['time']) ??
      notSentence ??
      (form ? { kind: 'table', lt, en, form } : `A table can have these times: ${NAMES_OF_TIMES}.`)
    );
  }
  if (nameAt('who') >= 0 || nameAt('whom') >= 0 || /[[\]]/.test(lt)) {
    return (
      misplaced(extras, 'Who and whom', ['who', 'whom']) ??
      notSentence ??
      pairOf({ lt, en, words: ['who', 'whom'].map((name) => values(name)[0]) }, pictures)
    );
  }
  if (/[{}]/.test(lt)) {
    const frame = readFrame(lt);
    if (!frame?.word || !frame.form) return 'Its gap has to look like this: {brolis:acc}.';
    return (
      misplaced(extras, 'An ending drill', ['rule', 'avoid', 'syllables']) ??
      notSentence ??
      (rule
        ? {
            ...{ kind: 'frame', en, rule, avoid: inParts('avoid'), syllables },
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
  return misplaced(extras, 'A word', ['syllables']) ?? notSentence ?? { kind: 'word', lt, en, syllables };
}

/** It names its two words by their Lithuanian. One of the same list has no id yet, so it can't be used. */
function pairOf(
  { lt, en, words }: { lt: string; en: string; words: (string | undefined)[] },
  pictures: Picture[],
): WrittenLine | string {
  const ids: string[] = [];
  for (const word of words) {
    if (!word) return 'It needs “who:” and “whom:” under it, such as “who: katė”.';
    const [found, another] = pictures.filter((each) => each.lt.toLowerCase() === word.toLowerCase());
    if (!found) return `The course has no word “${word}” with a picture.`;
    if (another) return `The course has “${word}” twice. Add this one with “Add a line”.`;
    ids.push(found.id);
  }
  const [who = '', whom = ''] = ids;
  return { kind: 'pair', lt, en, who, whom };
}

const NAMES_OF_TIMES = TIMES.map(({ name }) => name.toLowerCase()).join(', ');
const ONLY_PHRASES = 'Only phrases and talks go into Practice. Phrases end with “.”, “?” or “!”.';
const ONLY_PRACTICE = 'A talk only goes into Practice.';

function misplaced(extras: Draft['extras'], what: string, allowed: string[]): string | undefined {
  const wrong = extras.find(({ name }) => !allowed.includes(name));
  return wrong && `${what} can’t have “${wrong.name}:”.`;
}

/** Changes one Lithuanian word everywhere in the text, and leaves the English and the names in a talk alone. */
export function replaceInList(text: string, wrong: string, right: string) {
  /** The answers to a question about a talk are English, and a missing line is Lithuanian. */
  let isAboutTalk = false;
  const above: Extra[] = [];
  return text
    .split('\n')
    .map((whole) => {
      const own = whole.trim().replace(BULLET, '');
      const extra = readTalkLine(own);
      const name = extra?.name.toLowerCase();
      if (extra && name === 'person') above.push(extra);
      if (name === 'question' || name === 'reply to') isAboutTalk = name === 'question';
      if (name === 'person' || name === 'question' || (name === 'wrong' && isAboutTalk)) return whole;
      if (name && ['also', 'wrong tiles', 'wrong'].includes(name)) return replaceIn(whole, wrong, right);
      // What stands before it can have tabs of its own, which don't separate the languages.
      const said = extra && isOfTalk(extra, above) ? extra.value : own;
      const from = whole.lastIndexOf(said);
      const length = said.search(said.includes('\t') ? /\t/ : /=/);
      if (length < 0) return whole;
      const to = from + length;
      return whole.slice(0, from) + replaceIn(whole.slice(from, to), wrong, right) + whole.slice(to);
    })
    .join('\n');
}
