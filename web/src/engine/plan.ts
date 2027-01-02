import type { Course, StepProgress } from '@/app/services';
import type { ItemId, Lesson, Play } from '@/types';
import { type Random, shuffle } from './random';
import { isTraining } from './training';

/* Which lines come in which lesson of a step. What is asked about them is in steps.ts. */

/** How much help the exercises give: meeting a line, building it from tiles, writing it, and no help at all. */
export type Help = 'meet' | 'build' | 'write' | 'none';

export type Plan = {
  /** In the order in which they should be asked first. */
  lines: ItemId[];
  /** Comes last, in the place of one of the others. */
  talk?: ItemId;
  help: Help;
  /** About how many exercises there should be. Lines come again to get there. */
  count: number;
};

type PlanContext = {
  course: Course;
  /** Strength 0 to 9, or null for a line that the learner has never met. */
  strengthOf(id: ItemId): number | null;
  /** They said that they know it. */
  isKnown(id: ItemId): boolean;
  /** Lines to repeat, the one that has waited longest first. */
  dueItems: ItemId[];
  random: Random;
};

const LESSON = 8;
const HARD_LESSON = 15;
const PRACTICE = 9;
/** Lines from other steps in a lesson of the usual length, about a third. */
const OTHERS = 3;
const OTHERS_IN_HARD = 5;
/** With fewer lines, a Reminder would ask the same thing again and again. */
const FEWEST_IN_REMINDER = 5;
const DRILLS_IN_PRACTICE = 3;
const MIN_SENTENCES_IN_TEST = 5;

/** The lesson of a step that comes now. Only the last one can be hard, and a test always is. Null for practice. */
export function nextPlay(
  { kind }: Lesson,
  { partsDone, parts, isDone }: StepProgress,
  wantsHard: boolean,
): Play | null {
  if (kind === 'practice') return null;
  const part = isDone ? parts : Math.min(parts, partsDone + 1);
  return { part, parts, isHard: kind === 'review' || (wantsHard && part === parts) };
}

const linesOf = (steps: Lesson[]) => [...new Set(steps.flatMap(({ itemIds }) => itemIds))];

/** The steps of the same section, and those of all sections before it, in order. */
function sectionsOf({ topicId }: Lesson, course: Course) {
  const topics = course.levels.flatMap((level) => level.topics);
  const own = topics.findIndex(({ id }) => id === topicId);
  return {
    section: topics[own]?.lessons ?? [],
    sectionsBefore: topics.slice(0, Math.max(own, 0)).flatMap(({ lessons }) => lessons),
  };
}

/** At most one talk, and the other lines around it. */
export function planLesson(lesson: Lesson, play: Play | null, context: PlanContext): Plan {
  const { course, dueItems } = context;
  const isTalk = (id: ItemId) => course.item(id).kind === 'talk';
  const { section, sectionsBefore } = sectionsOf(lesson, course);
  const older = lesson.kind === 'reminder' ? linesOf(sectionsBefore) : [];
  const talk = lesson.itemIds.find(isTalk) ?? dueItems.find((id) => older.includes(id) && isTalk(id));

  const withoutTalks = (ids: ItemId[]) => ids.filter((id) => !isTalk(id));
  const plan = planLines({ ...lesson, itemIds: withoutTalks(lesson.itemIds) }, play, {
    ...context,
    dueItems: withoutTalks(dueItems),
    section: section.map((step) => ({ ...step, itemIds: withoutTalks(step.itemIds) })),
    sectionsBefore,
    places: talk ? 1 : 0,
  });
  return talk ? { ...plan, talk } : plan;
}

type LinesContext = PlanContext & {
  section: Lesson[];
  sectionsBefore: Lesson[];
  /** How many exercises are something else. */
  places: number;
};

function planLines(
  lesson: Lesson,
  play: Play | null,
  { course, strengthOf, isKnown, dueItems, random, section, sectionsBefore, places }: LinesContext,
): Plan {
  const { kind, itemIds } = lesson;
  if (kind === 'practice' || !play)
    return { lines: shuffle(itemIds, random).slice(0, PRACTICE - places), help: 'build', count: 0 };

  const { part, parts, isHard } = play;
  const before = section.slice(
    0,
    section.findIndex(({ id }) => id === lesson.id),
  );
  const isDrill = (id: ItemId) => isTraining(course.item(id));
  const some = (ids: ItemId[], count: number) => shuffle(ids, random).slice(0, count);
  /** What they haven't met, then what they find hard. So every line comes once before any comes again. */
  const mostNeeded = (ids: ItemId[]) => {
    const need = (id: ItemId) => strengthOf(id) ?? -1;
    return shuffle(ids, random).sort((a, b) => need(a) - need(b));
  };
  /** For a hard lesson. A reminder doesn't belong to the section that it's in. */
  const fromEarlierSteps = (own: ItemId[], count: number) => {
    const earlier = linesOf(before.filter((step) => step.kind !== 'reminder'));
    return some(
      earlier.filter((id) => !own.includes(id)),
      count,
    );
  };
  const count = (isHard ? HARD_LESSON : LESSON) - places;

  switch (kind) {
    case 'new': {
      if (isHard)
        return { lines: [...itemIds, ...fromEarlierSteps(itemIds, OTHERS_IN_HARD)], help: 'none', count };
      const half = Math.ceil(itemIds.length / 2);
      if (part === 1) return { lines: parts > 1 ? itemIds.slice(0, half) : itemIds, help: 'meet', count };
      if (part === 2)
        return {
          lines: [...itemIds.slice(half), ...some(itemIds.slice(0, half), OTHERS)],
          help: 'meet',
          count,
        };
      return { lines: itemIds, help: part === 3 ? 'build' : 'write', count };
    }
    case 'reminder': {
      const learning = itemIds.filter((id) => !isKnown(id));
      const missing = Math.max(0, FEWEST_IN_REMINDER - learning.length);
      const own = [...mostNeeded(learning), ...some(itemIds.filter(isKnown), missing)];
      const older = new Set(linesOf(sectionsBefore));
      const others = dueItems.filter((id) => older.has(id) && !itemIds.includes(id)).slice(0, OTHERS);
      if (isHard) others.push(...fromEarlierSteps(itemIds, OTHERS));
      return {
        lines: [...own.slice(0, count - others.length), ...others],
        help: isHard ? 'none' : part === 1 ? 'build' : 'write',
        count,
      };
    }
    case 'variations': {
      const practised = new Set(linesOf(before.filter((step) => step.kind === 'variations')));
      const own = mostNeeded(itemIds.filter((id) => !practised.has(id)));
      const others = isHard
        ? fromEarlierSteps(own, OTHERS_IN_HARD)
        : mostNeeded(itemIds.filter((id) => practised.has(id))).slice(0, OTHERS);
      const drills = own.filter(isDrill);
      const sentences = own.filter((id) => !isDrill(id));
      const room = count - others.length;
      const drillCount = Math.max(Math.min(DRILLS_IN_PRACTICE, room - 4), room - sentences.length);
      const chosen = drills.slice(0, drillCount);
      return {
        lines: [...sentences.slice(0, room - chosen.length), ...chosen, ...others],
        help: isHard ? 'none' : part === 1 ? 'build' : 'write',
        count,
      };
    }
    case 'review': {
      const taught = new Set(linesOf(section.filter((step) => step.kind === 'new')));
      const sentences = itemIds.filter((id) => !taught.has(id));
      const lines = itemIds.filter((id) => taught.has(id));
      // The words are asked together, by matching them.
      const room = count - 1 - lines.filter((id) => course.item(id).kind !== 'word').length;
      return {
        lines: [...lines, ...some(sentences, Math.max(MIN_SENTENCES_IN_TEST, room))],
        help: 'none',
        count,
      };
    }
  }
}
