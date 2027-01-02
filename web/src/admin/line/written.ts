import type { AdminTopic, LineToEdit, WrittenLine } from '@/api/admin';
import { readFrame } from './frame';

/* What an editor writes for a line, and what the pages around it need to know about that. */

/** As long and as many as the server takes. */
export const MAX_LENGTH = 200;
export const MOST_TEXTS = 20;

/** The Lithuanian as it's written, which has a gap when it's a drill. */
export function lithuanianOf(line: WrittenLine): string {
  if (line.kind === 'talk') return line.turns.map(({ lt }) => lt).join(' ');
  return line.kind === 'frame' ? line.frame : line.lt;
}

export type WrittenTalk = Extract<WrittenLine, { kind: 'talk' }>;
export type WrittenQuestion = WrittenTalk['questions'][number];

/** Whether a question of a talk asks for a line of it, and not about what it says. */
export const isReply = ({ replyTo }: WrittenQuestion) => typeof replyTo === 'number';

/** The server puts the fields in an order of its own. One without a value is the same as one that isn't there. */
const inOrder = (line: WrittenLine) =>
  JSON.stringify(line, (_, part) =>
    part && typeof part === 'object' && !Array.isArray(part)
      ? Object.fromEntries(
          Object.entries(part)
            .filter(([, value]) => value !== null)
            .sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : part,
  );
export const isSame = (one: WrittenLine, other: WrittenLine) => inOrder(one) === inOrder(other);

/** The server takes no line with something empty in it. */
export function isFilledIn(line: WrittenLine): boolean {
  const texts = [line.en, lithuanianOf(line)];
  // A gap without its word still has its marks.
  if (line.kind === 'frame') texts.push(line.rule, readFrame(line.frame)?.word ?? '?');
  if (line.kind === 'drill') texts.push(line.tip, ...line.options.map(({ text }) => text));
  if (line.kind === 'pair') texts.push(line.who, line.whom);
  if (line.kind === 'number') texts.push(line.shows);
  if (line.kind === 'talk') {
    texts.push(...line.people.map(({ name }) => name));
    texts.push(...line.turns.flatMap(({ who, lt, en }) => [who, lt, en]));
    for (const asked of line.questions)
      texts.push(...asked.wrong, ...(isReply(asked) ? [] : [asked.question ?? '', asked.answer ?? '']));
  }
  return texts.every((text) => text.trim());
}

/** Changes one word in a text, and keeps its capital. */
export function replaceIn(text: string, wrong: string, right: string): string {
  const word = new RegExp(`(?<!\\p{L})${wrong}(?!\\p{L})`, 'giu');
  const isCapital = (found: string) => found !== found.toLowerCase();
  return text.replace(word, (found) =>
    isCapital(found) ? right.slice(0, 1).toUpperCase() + right.slice(1) : right.toLowerCase(),
  );
}

/** Changes one word in every Lithuanian text of a line, and leaves words alone that only have it inside. */
export function replaceWord(line: WrittenLine, wrong: string, right: string): WrittenLine {
  const fix = (text: string) => replaceIn(text, wrong, right);
  switch (line.kind) {
    case 'word':
    case 'drill':
    case 'table':
    case 'pair':
    case 'number':
      return { ...line, lt: fix(line.lt) };
    case 'phrase':
      return {
        ...line,
        lt: fix(line.lt),
        alternatives: line.alternatives.map(fix),
        decoys: line.decoys.map(fix),
      };
    case 'frame':
      return { ...line, frame: fix(line.frame) };
    case 'talk':
      return {
        ...line,
        turns: line.turns.map((turn) => ({ ...turn, lt: fix(turn.lt) })),
        questions: line.questions.map((asked) =>
          isReply(asked) ? { ...asked, wrong: asked.wrong.map(fix) } : asked,
        ),
      };
  }
}

/** Such as "lesson 1, Practice 2 and lesson 3 of Orai". */
export function whereIn({ topicId, usedIn }: LineToEdit, topics: AdminTopic[]): string {
  const places = usedIn.map(({ topicId: id, lesson, isPractice }) => {
    const place = `${isPractice ? 'Practice' : 'lesson'} ${lesson}`;
    return id === topicId ? place : `${place} of ${topics.find((topic) => topic.id === id)?.name ?? id}`;
  });
  const last = places.pop();
  if (!last) return 'no lesson';
  return places.length ? `${places.join(', ')} and ${last}` : last;
}

export const LEFT = 'Someone who left';
