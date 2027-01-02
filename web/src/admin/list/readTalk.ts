import { fold } from '@/engine/text';
import { MAX_LENGTH, MOST_TEXTS, type WrittenQuestion, type WrittenTalk } from '../line/written';

/* A talk in a list. What belongs to it stands in the lines under it:

   Talk: At the café
     person: The waiter, zilvinas
     person: Ona, rima
     The waiter: Ko norėtumėte? = What would you like?
     Ona: Norėčiau arbatos. = I’d like some tea.
     question: What does Ona want? = Tea
     wrong: Coffee
     wrong: Milk
     reply to: 1
     wrong: Štai jūsų sąskaita.
     wrong: Ko norėtumėte? */

/** What stands before the colon, and what comes after it. For what someone says, that's their name. */
export type Extra = { name: string; value: string };

/** @returns What the talk is called. */
export const readTalkHeading = (text: string) => /^#*\s*talk\s*:\s*(.+)$/i.exec(text)?.[1]?.trim();

/** Something with a colon, before any English. */
export function readTalkLine(text: string): Extra | null {
  const [, name = '', value = ''] = /^([^:=\t]+?)\s*:\s*(.*)$/.exec(text) ?? [];
  return name ? { name, value } : null;
}

const PERSON = /^(.+?)\s*,\s*([^,]+)$/;
/** @returns Who it is, for a line with a person. */
const nameIn = ({ name, value }: Extra) =>
  name.toLowerCase() === 'person' ? PERSON.exec(value)?.[1] : undefined;
const KEYS = ['person', 'question', 'reply to', 'wrong'];

/**
 * Whether it's surely about the talk above it, also after an empty line. "Susitinkame 3:30." is a phrase with a colon,
 * and nobody in the talk is called "Susitinkame 3".
 */
export function isOfTalk({ name }: Extra, above: Extra[]) {
  return [...KEYS, ...above.flatMap((each) => nameIn(each) ?? [])].some(
    (known) => known.toLowerCase() === name.toLowerCase(),
  );
}

/** The two sides of a "=". */
function sidesOf(text: string): [string, string] | null {
  const at = text.indexOf('=');
  const sides: [string, string] = [text.slice(0, at).trim(), text.slice(at + 1).trim()];
  return at >= 0 && sides.every(Boolean) ? sides : null;
}

/** @returns Why it can't be read, when it can't. What a talk needs beyond that, the server says. */
export function talkOf(en: string, extras: Extra[]): WrittenTalk | string {
  const people: WrittenTalk['people'] = [];
  const turns: WrittenTalk['turns'] = [];
  const questions: (WrittenQuestion & { wrong: string[] })[] = [];
  for (const { name, value } of extras) {
    const sides = sidesOf(value);
    switch (name.toLowerCase()) {
      case 'person': {
        const [, person, voice] = PERSON.exec(value) ?? [];
        if (!person || !voice) return 'A person needs a name and a voice, such as “person: Ona, rima”.';
        people.push({ name: person, voice: fold(voice) });
        break;
      }
      case 'question':
        if (!sides) return 'A question needs its answer, such as “question: What does Ona want? = Tea”.';
        questions.push({ replyTo: null, question: sides[0], answer: sides[1], wrong: [] });
        break;
      case 'reply to':
        if (!/^[1-9]\d?$/.test(value))
          return '“reply to:” needs the number of a line, such as “reply to: 1”.';
        questions.push({ replyTo: Number(value), question: null, answer: null, wrong: [] });
        break;
      case 'wrong': {
        const asked = questions.at(-1);
        if (!asked) return '“wrong:” has to stand under “question:” or “reply to:”.';
        if (!value) return 'There’s nothing after “wrong:”.';
        asked.wrong.push(value);
        break;
      }
      default:
        if (!sides) return `“${name}:” needs the Lithuanian, then “=”, then the English.`;
        turns.push({ who: name, lt: sides[0], en: sides[1] });
    }
  }
  const texts = [
    en,
    ...people.flatMap(({ name, voice }) => [name, voice]),
    ...turns.flatMap(({ who, lt, en }) => [who, lt, en]),
    ...questions.flatMap(({ question, answer, wrong }) => [question ?? '', answer ?? '', ...wrong]),
  ];
  if (texts.some((text) => text.length > MAX_LENGTH)) return `It’s longer than ${MAX_LENGTH} letters.`;
  const lists = [people, turns, questions, ...questions.map(({ wrong }) => wrong)];
  if (lists.some(({ length }) => length > MOST_TEXTS)) return `It has more than ${MOST_TEXTS} of something.`;
  return { kind: 'talk', en, people, turns, questions };
}
