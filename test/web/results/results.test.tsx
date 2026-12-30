import { renderWith } from '@test/helpers/fakes';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, StrictMode } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Complete } from '@/results/Complete';
import { Missed } from '@/results/Missed';
import { OutOfHearts } from '@/results/OutOfHearts';
import { lastSevenDays, Streak } from '@/results/Streak';
import type { Lesson } from '@/types';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const lesson: Lesson = {
  id: 'raides-1',
  name: 'Lesson 1',
  kind: 'new',
  itemIds: [],
  topicId: 'raides',
  level: 1,
};

type Props = ComponentProps<typeof Complete>;

function showComplete(props: Partial<Props> = {}) {
  render(
    <Complete
      lesson={lesson}
      topicName="Raidės"
      play={{ part: 1, parts: 3, isHard: false }}
      step={{ partsDone: 1, parts: 3, isDone: false, isGold: false }}
      reward={{ xp: 15, firstToday: true, perfect: false, streak: 3, turnedGold: false, finishedStep: false }}
      right={9}
      total={10}
      xpToday={15}
      dailyGoal={20}
      onContinue={vi.fn()}
      {...props}
    />,
  );
  return document.body;
}

test('a finished lesson shows its numbers and what is left of the goal', () => {
  const page = showComplete();
  for (const text of ['Raidės · New', 'Lesson 1 of 3 is done.', '+15XP', '9 of 10right', '3day streak'])
    expect(page).toHaveTextContent(text);
  expect(page).toHaveTextContent('5 XP to today’s goal');
  expect(screen.getByRole('progressbar', { name: 'Today’s goal' })).toHaveAttribute('aria-valuenow', '15');
});

test('going past the goal fills the bar and no further', () => {
  const page = showComplete({ xpToday: 1250, dailyGoal: 50 });
  expect(page).toHaveTextContent('Today’s goal reached');
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
});

test('a practice says so', () => {
  const practice: Lesson = { ...lesson, id: 'practice', name: 'Practice', kind: 'practice', topicId: null };
  expect(showComplete({ lesson: practice, topicName: null, play: null, hearts: 1 })).toHaveTextContent(
    'You finished your practice.You have 1 heart.',
  );
});

describe('what happened to the step', () => {
  const reward = {
    xp: 15,
    firstToday: true,
    perfect: true,
    streak: 3,
    turnedGold: false,
    finishedStep: false,
  };
  const last = { part: 3, parts: 3, isHard: false };
  const done = { partsDone: 3, parts: 3, isDone: true, isGold: false };

  test.each<[string, Partial<Props>]>([
    [
      'You turned this step to gold.',
      {
        play: { ...last, isHard: true },
        step: { ...done, isGold: true },
        reward: { ...reward, turnedGold: true, finishedStep: true },
      },
    ],
    ['This step is done.', { play: last, step: done, reward: { ...reward, finishedStep: true } }],
    [
      'This step is done, and green. You can go for gold any time.',
      {
        play: { ...last, isHard: true },
        step: done,
        reward: { ...reward, perfect: false, finishedStep: true },
      },
    ],
    ['You practised it again.', { play: last, step: done, reward }],
    ['You practised it again. It stays gold.', { play: last, step: { ...done, isGold: true }, reward }],
  ])('%s', (text, props) => {
    showComplete(props);
    expect(screen.getByText(text, { exact: false })).toBeInTheDocument();
    // Gold only ever means gold.
    const isGolden = props.reward?.turnedGold;
    expect(screen.getByRole('main').classList.contains('bg-amber')).toBe(!!isGolden);
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveAttribute(
      'data-variant',
      isGolden ? 'dark' : 'secondary',
    );
  });
});

test('Enter goes on without reaching for the mouse', async () => {
  const onContinue = vi.fn();
  showComplete({ onContinue });
  await userEvent.keyboard('{Enter}');
  expect(onContinue).toHaveBeenCalledOnce();
});

test.each([
  [1, 'Let’s go over the one you missed.'],
  [3, 'Let’s go over the 3 you missed.'],
])('the interlude counts %i missed', (count, text) => {
  render(<Missed count={count} onContinue={vi.fn()} />);
  expect(screen.getByRole('heading')).toHaveTextContent(text);
});

test('the last seven days end today and cross a month and a change of clocks', () => {
  const days = lastSevenDays({ '2026-03-29': 10, '2026-04-01': 20, '2026-03-20': 5 }, '2026-04-01');
  expect(days.map((day) => day.date)).toEqual([
    '2026-03-26',
    '2026-03-27',
    '2026-03-28',
    '2026-03-29',
    '2026-03-30',
    '2026-03-31',
    '2026-04-01',
  ]);
  expect(days.filter((day) => day.practised).map((day) => day.date)).toEqual(['2026-03-29', '2026-04-01']);
});

test('the streak page names each day and whether it was practised', () => {
  render(<Streak streak={1} days={lastSevenDays({ '2026-12-29': 10 }, '2026-12-29')} onContinue={vi.fn()} />);
  expect(screen.getByRole('heading')).toHaveTextContent('1 day streak');
  const days = screen.getAllByRole('listitem');
  expect(days[6]).toHaveTextContent('Tuesday: practised');
  expect(days[5]).toHaveTextContent('Monday: no practice');
});

test('without hearts, the wait counts down and both ways out work', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const onPractise = vi.fn();
  const onLeave = vi.fn();
  const { services } = renderWith(
    <StrictMode>
      <OutOfHearts nextHeartAt={Date.now() + 90_000} onPractise={onPractise} onLeave={onLeave} />
    </StrictMode>,
  );
  expect(document.body).toHaveTextContent('the next one comes in 2 minutes.');
  act(() => void vi.advanceTimersByTime(60_000));
  expect(document.body).toHaveTextContent('the next one comes in 1 minute.');
  await user.click(screen.getByRole('button', { name: 'Practise for a heart' }));
  await user.click(screen.getByRole('button', { name: 'Leave lesson' }));
  expect(onPractise).toHaveBeenCalledOnce();
  expect(onLeave).toHaveBeenCalledOnce();
  expect(services.progress.leaveEarly).toHaveBeenCalledOnce();
});
