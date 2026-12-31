import { course } from '@test/helpers/engine';
import { blankProgress, fakeProgress, renderWith } from '@test/helpers/fakes';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { LessonReward, ProgressStore } from '@/app/services';
import { judge } from '@/engine/judge';
import { type Session, startSession } from '@/engine/session';
import { MomentContext, type ShowMoment } from '@/moments/useMoment';
import { LessonFlow } from '@/player/LessonFlow';
import { savedLesson, saveLesson } from '@/player/savedLesson';
import type { Lesson, Play, Step } from '@/types';

/* Which moment a lesson shows, and when. How they look and end is in test/web/moments. */

beforeEach(() => sessionStorage.clear());

const lesson = course.lesson('raides-r') as Lesson;
const steps: Step[] = Array.from({ length: 13 }, () => ({
  type: 'letter',
  itemId: 'l-suo',
  options: ['š', 's'],
}));
const hard: Play = { part: 1, parts: 1, isHard: true };
const usual: Play = { ...hard, isHard: false };
const reward: LessonReward = {
  xp: 25,
  firstToday: false,
  perfect: true,
  streak: 1,
  turnedGold: true,
  finishedStep: true,
};

/** Goes on with a lesson that was saved, as after a refresh. */
function open(
  session: Partial<Session>,
  progress: Partial<ProgressStore> = {},
  counted: LessonReward | null = null,
  isLeft = false,
) {
  const { play = usual, queue = [] } = session;
  const plan = queue.length ? queue.map(({ step }) => step) : steps;
  saveLesson('visit', course, {
    session: { ...startSession(lesson, play, plan, 5, 0), ...session },
    reward: counted,
    isLeft,
  });
  const show = vi.fn<ShowMoment>((_, then) => void then());
  const onDone = vi.fn();
  renderWith(
    <MomentContext value={show}>
      <LessonFlow lesson={lesson} visit="visit" onLeave={vi.fn()} onDone={onDone} />
    </MomentContext>,
    { judge, course, progress: { ...fakeProgress(), ...progress } },
  );
  return { shown: () => show.mock.calls.map(([{ kind }]) => kind), show, onDone };
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
async function answer(letter: 'š' | 's') {
  await press(letter);
  await press('Check');
}

describe('gold is lost', () => {
  test('after Continue, and only at the first mistake', async () => {
    const { shown } = open({ play: hard });
    await answer('s');
    expect(shown()).toEqual([]);
    await press('Continue');
    expect(shown()).toEqual(['lost']);
    await answer('s');
    await press('Continue');
    expect(shown()).toEqual(['lost']);
  });

  test('not in a usual lesson', async () => {
    const { shown } = open({ play: usual });
    await answer('s');
    await press('Continue');
    expect(shown()).toEqual([]);
  });

  test('not when the step is gold already', async () => {
    const isGold = { partsDone: 1, parts: 1, isDone: true, isGold: true };
    const { shown } = open({ play: hard }, { stepProgress: () => isGold });
    await answer('s');
    await press('Continue');
    expect(shown()).toEqual([]);
  });
});

describe('five in a row', () => {
  test('after Continue, and once in a lesson, also with a refresh in between', async () => {
    const { shown } = open({ run: 4 });
    await answer('š');
    expect(shown()).toEqual([]);
    await press('Continue');
    expect(shown()).toEqual(['five']);
    expect(savedLesson('visit', course)?.session.fiveSeen).toBe(true);
  });

  test('not a second time', async () => {
    const { shown } = open({ run: 4, fiveSeen: true });
    await answer('š');
    await press('Continue');
    expect(shown()).toEqual([]);
  });

  test('not after the last answer, because the results come then', async () => {
    const { shown } = open(
      { run: 4, index: steps.length - 1 },
      { finishLesson: () => ({ ...reward, turnedGold: false }) },
    );
    await answer('š');
    await press('Continue');
    expect(await screen.findByRole('heading', { name: 'Puiku!' })).toBeInTheDocument();
    expect(shown()).toEqual([]);
  });
});

describe('the results', () => {
  const finished: Partial<Session> = {
    phase: 'finished',
    play: hard,
    result: { lessonId: lesson.id, kind: lesson.kind, answers: [], mistakes: 0, seconds: 60, play: hard },
  };

  test('come after the gold', async () => {
    const { shown } = open({ play: hard, index: steps.length - 1 }, { finishLesson: () => reward });
    await answer('š');
    expect(shown()).toEqual([]);
    await press('Continue');
    expect(await screen.findByText('You turned this step to gold.')).toBeInTheDocument();
    expect(shown()).toEqual(['gold']);
  });

  test.each([
    ['after the last answer', null],
    ['of the results', reward],
  ])('have no gold before them after a refresh %s', async (_, counted) => {
    const { shown } = open(finished, { finishLesson: () => reward }, counted);
    expect(await screen.findByText('You turned this step to gold.')).toBeInTheDocument();
    expect(shown()).toEqual([]);
  });

  const allDone = (without?: string): Partial<ProgressStore> => ({
    progress: { ...blankProgress, lessonsDone: { a: 1 } },
    stepProgress: ({ id, topicId }) => {
      const isDone = topicId === lesson.topicId && id !== without;
      return { partsDone: Number(isDone), parts: 1, isDone, isGold: false };
    },
  });

  test('lead to the path through the end of a section', async () => {
    const { show, onDone } = open(finished, allDone(), reward);
    await press('Continue');
    expect(show).toHaveBeenCalledOnce();
    expect(show.mock.calls[0]?.[0]).toMatchObject({
      kind: 'section',
      level: 1,
      done: { id: 'raides' },
      next: { id: 'labas' },
    });
    expect(onDone).toHaveBeenCalledOnce();
    // A refresh in the middle of it brings the results again, but not this.
    expect(savedLesson('visit', course)).toMatchObject({ reward, isLeft: true });
  });

  test('lead straight to the path when a refresh cut the end of the section short', async () => {
    const { shown, onDone } = open(finished, allDone(), reward, true);
    await press('Continue');
    expect(shown()).toEqual([]);
    expect(onDone).toHaveBeenCalledOnce();
  });

  test.each([
    ['a step of the section is still open', allDone('raides-2'), reward],
    ['the step was done before', allDone(), { ...reward, finishedStep: false }],
  ])('lead straight to the path when %s', async (_, progress, counted) => {
    const { shown, onDone } = open(finished, progress, counted);
    await press('Continue');
    expect(shown()).toEqual([]);
    expect(onDone).toHaveBeenCalledOnce();
  });
});
