import type { AdminLine, AdminTopic, TopicPlan } from '@/api/admin';

/* What an editor decides about a topic, and what the pages around it need to know about that. */

/** As the server has it. */
export const MAX_LENGTH = 200;
export const MOST_LESSONS = 10;

const inLevel = (topics: AdminTopic[], number: number) => topics.filter(({ level }) => level === number);

/** @param topics In the order of the path. */
export function planOf(topic: AdminTopic, topics: AdminTopic[]): TopicPlan {
  const { id, name, translation, grammar, level, lessons } = topic;
  const others = inLevel(topics, level);
  const place = others.findIndex((other) => other.id === id);
  return {
    ...{ name, translation, grammar, level },
    ...{ after: others[place - 1]?.id ?? null, lessons: lessons.length },
  };
}

/** A new one goes after the one that was open. */
export const emptyPlan = (before: AdminTopic): TopicPlan => ({
  ...{ name: '', translation: '', grammar: '' },
  ...{ level: before.level, after: before.id, lessons: 2 },
});

/** The topics that it can come after, in the order of the path. */
export const othersIn = (topics: AdminTopic[], level: number, id?: string) =>
  inLevel(topics, level).filter((topic) => topic.id !== id);

export const isFilledIn = ({ name, translation }: TopicPlan) => !!name.trim() && !!translation.trim();

export const isSame = (one: TopicPlan, other: TopicPlan) =>
  (Object.keys(one) as (keyof TopicPlan)[]).every((key) => one[key] === other[key]);

/** Such as "1, 2 and 3". */
export const inWords = (all: string[]) =>
  [all.slice(0, -1).join(', '), ...all.slice(-1)].filter(Boolean).join(' and ');

/** Not in the next release. One that's only planned has nothing that isn't ready, but no release takes it either. */
export const isWaiting = ({ state, lessons }: AdminTopic) => state === 'waiting' || !lessons.length;

/** The lines of a topic that aren't ready yet. */
export const heldIn = ({ id }: AdminTopic, lines: AdminLine[]) =>
  lines.filter(({ topicId, isHeld, isOut }) => topicId === id && isHeld && !isOut);

/** What a new topic waits for, such as "3 lines aren’t ready yet, and lesson 2 is empty". Null when it's complete. */
export function whatWaits(topic: AdminTopic, lines: AdminLine[]): string | null {
  const { lessons } = topic;
  if (!lessons.length) return 'it has no lessons';
  const inCourse = lines.filter(({ isOut }) => !isOut);
  const held = heldIn(topic, lines).length;
  const known = new Set(inCourse.map((line) => line.id));
  const empty = lessons.flatMap((ids, place) =>
    ids.some((line) => known.has(line)) ? [] : [`${place + 1}`],
  );
  const parts = [
    held && (held === 1 ? 'one line isn’t ready yet' : `${held} lines aren’t ready yet`),
    empty.length &&
      `lesson${empty.length === 1 ? '' : 's'} ${inWords(empty)} ${empty.length === 1 ? 'is' : 'are'} empty`,
  ].filter(Boolean);
  return parts.join(', and ') || null;
}
