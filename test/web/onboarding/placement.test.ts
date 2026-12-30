import { fakeCourse } from '@test/helpers/fakes';
import { expect, test } from 'vitest';
import {
  MAX_QUESTIONS,
  nextQuestion,
  type PlacementAnswer,
  type PlacementQuestion,
  placementAfter,
} from '@/onboarding/placement';

const course = fakeCourse();
const TOP = course.levels.length;

/** Repeatable random numbers (mulberry32), so that the simulated results don't change between runs. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s’'-]/gu, '');

/** Answers a question blindly. With tiles the guesser even knows how many words the answer has. */
function guess({ step }: PlacementQuestion, random: () => number): boolean {
  const item = course.item(step.itemId);
  if (step.type === 'ending') {
    const choice = step.options[Math.floor(random() * step.options.length)];
    return item.lt.includes(`[${choice}]`);
  }
  const answer = plain(step.type === 'meaning' ? item.en : item.lt);
  const bank = [...step.tiles];
  const built = answer.split(' ').map(() => bank.splice(Math.floor(random() * bank.length), 1)[0]);
  return plain(built.join(' ')) === answer;
}

type Learner = (question: PlacementQuestion, random: () => number) => boolean;

/** Knows the lower levels but slips now and then, knows a little of their own level, and guesses at the rest. */
const learnerAt =
  (level: number): Learner =>
  (question, random) => {
    const known = question.level < level ? 0.9 : question.level === level ? 0.25 : 0.05;
    return random() < known || guess(question, random);
  };

function takeTest(learner: Learner, random: () => number) {
  const answers: PlacementAnswer[] = [];
  const questions: PlacementQuestion[] = [];
  for (let next = nextQuestion(course, answers, random); next; next = nextQuestion(course, answers, random)) {
    questions.push(next);
    answers.push({ itemId: next.step.itemId, ok: learner(next, random) });
  }
  return { questions, level: placementAfter(answers, TOP).level };
}

/** Runs the test many times and tells what share of the learners landed on a level. */
function takeMany(learner: Learner, times: number) {
  const random = seeded(7);
  const runs = Array.from({ length: times }, () => takeTest(learner, random));
  return (test: (level: number) => boolean) => runs.filter((run) => test(run.level)).length / times;
}

test('someone who knows everything reaches the top level, and someone new stops after two questions', () => {
  const expert = takeTest(() => true, seeded(1));
  expect(expert.level).toBe(TOP);
  expect(expert.questions.length).toBeLessThanOrEqual(MAX_QUESTIONS);
  const beginner = takeTest(() => false, seeded(1));
  expect(beginner).toMatchObject({ level: 1, questions: { length: 2 } });
});

test('one slip does not end the test', () => {
  const answer = (ok: boolean, i: number) => ({ itemId: `${i}`, ok });
  expect(placementAfter([false, true].map(answer), TOP)).toMatchObject({ level: 1, done: false });
  expect(placementAfter([false, true, true].map(answer), TOP)).toMatchObject({ level: 2, done: false });
  expect(placementAfter([true, true, false, false].map(answer), TOP)).toMatchObject({ level: 2, done: true });
});

test('the test is short, never gets easier and never repeats a line', () => {
  const random = seeded(3);
  for (let i = 0; i < 200; i++) {
    const { questions } = takeTest(learnerAt((i % TOP) + 1), random);
    expect(questions.length).toBeLessThanOrEqual(MAX_QUESTIONS);
    expect(new Set(questions.map((q) => q.step.itemId)).size).toBe(questions.length);
    const levels = questions.map((q) => q.level);
    expect(levels).toEqual(levels.toSorted((a, b) => a - b));
  }
});

test('every question can be answered', () => {
  const random = seeded(5);
  for (let i = 0; i < 200; i++)
    for (const { step } of takeTest(() => true, random).questions) {
      const item = course.item(step.itemId);
      if (step.type === 'ending') expect(step.options.some((o) => item.lt.includes(`[${o}]`))).toBe(true);
      else
        expect(step.tiles.map(plain)).toEqual(
          expect.arrayContaining(plain(step.type === 'meaning' ? item.en : item.lt).split(' ')),
        );
    }
});

test('someone who only guesses starts at level 1 or 2', () => {
  const share = takeMany(guess, 1000);
  expect(share((level) => level > 2)).toBeLessThan(0.005);
});

test.each(course.levels.map((level) => level.number))(
  'a level %i learner lands within one level',
  (level) => {
    const share = takeMany(learnerAt(level), 200);
    expect(share((placed) => Math.abs(placed - level) <= 1)).toBeGreaterThan(0.85);
  },
);
