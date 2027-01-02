import type { WrittenTalk } from './written';

/* What changes in the rest of a talk when somebody changes one part of it. */

export const FEWEST_LINES = 2;
export const MOST_LINES = 4;
export const FEWEST_QUESTIONS = 2;
export const MOST_QUESTIONS = 3;

export const EMPTY_QUESTION = { replyTo: null, question: '', answer: '', wrong: ['', ''] };

/** With names that fit the voices, until somebody writes others. */
export const EMPTY_TALK: WrittenTalk = {
  kind: 'talk',
  en: '',
  people: [
    { name: 'Ona', voice: 'rima' },
    { name: 'Jonas', voice: 'zilvinas' },
  ],
  turns: [
    { who: 'Ona', lt: '', en: '' },
    { who: 'Jonas', lt: '', en: '' },
  ],
  questions: [EMPTY_QUESTION, { ...EMPTY_QUESTION, replyTo: 1 }],
};

/** Their lines go with them. */
export function renamed(talk: WrittenTalk, place: number, name: string): WrittenTalk {
  const old = talk.people[place]?.name;
  return {
    ...talk,
    people: talk.people.map((person, at) => (at === place ? { ...person, name } : person)),
    turns: talk.turns.map((turn) => (turn.who === old ? { ...turn, who: name } : turn)),
  };
}

/** The lines that can be missing: those where the other person answers. Each with the number of the line before it. */
export const repliesIn = ({ turns }: Pick<WrittenTalk, 'turns'>) =>
  turns.flatMap(({ who, lt }, at) => (at && turns[at - 1]?.who !== who ? { replyTo: at, lt } : []));

/** One more line, by whoever didn't say the last one. */
export function withOneMore(talk: WrittenTalk): WrittenTalk {
  const last = talk.turns.at(-1)?.who;
  const who = (talk.people.find(({ name }) => name !== last) ?? talk.people[0])?.name ?? '';
  return { ...talk, turns: [...talk.turns, { who, lt: '', en: '' }] };
}

/** The questions count the lines, so they go on asking for the same one as long as it's there. */
export function withoutLine(talk: WrittenTalk, place: number): WrittenTalk {
  const turns = talk.turns.filter((_, at) => at !== place);
  const [first] = repliesIn({ turns });
  const moved = (replyTo: number) => {
    const missing = replyTo > place ? replyTo - 1 : replyTo;
    const isThere = replyTo !== place && repliesIn({ turns }).some((reply) => reply.replyTo === missing);
    return isThere ? missing : (first?.replyTo ?? 1);
  };
  return {
    ...talk,
    turns,
    questions: talk.questions.map((asked) =>
      typeof asked.replyTo === 'number' ? { ...asked, replyTo: moved(asked.replyTo) } : asked,
    ),
  };
}
