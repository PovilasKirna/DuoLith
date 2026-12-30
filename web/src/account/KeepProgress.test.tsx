import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { type Account, type AccountService, type Course, ServicesProvider } from '@/app/services';
import { judge } from '@/engine/judge';
import { blankProgress } from '@/engine/progress';
import {
  createProgressStore,
  PROGRESS_KEY,
  type ProgressSource,
  useProgressStore,
} from '@/engine/progress-store';
import { LessonFlow } from '@/player/LessonFlow';
import { fakeCourse, fakeSound } from '@/test/fakes';
import type { Lesson } from '@/types';

const sound = fakeSound();
const GUEST: Account = { learner: null, waysToSignIn: [], offered: ['google'] };

type AppProps = {
  course: Course;
  source: ProgressSource;
  account: AccountService;
  lesson: Lesson;
  onDone: () => void;
};

function App({ course, source, account, lesson, onDone }: AppProps) {
  const progress = useProgressStore(source);
  return (
    <ServicesProvider services={{ course, judge, sound, account, progress }}>
      <LessonFlow lesson={lesson} onLeave={vi.fn()} onDone={onDone} />
    </ServicesProvider>
  );
}

const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));

/** Finishes a lesson with one letter, and goes on to the second page of the results. */
async function finishLesson({
  before = 2,
  account = GUEST as Account | null,
  kind = 'new' as Lesson['kind'],
} = {}) {
  const course = fakeCourse();
  const lesson: Lesson = {
    id: 'letters',
    name: 'Letters',
    kind,
    itemIds: ['l-suo'],
    topicId: null,
    level: null,
  };
  localStorage.clear();
  const done = Array.from({ length: before }, (_, i) => [`lesson-${i}`, 1]);
  localStorage.setItem(
    PROGRESS_KEY,
    JSON.stringify({ ...blankProgress(), lessonsDone: Object.fromEntries(done), updatedAt: 1 }),
  );
  const store = createProgressStore({ course });
  const service: AccountService = {
    problem: null,
    read: vi.fn(async () => {
      if (!account) throw new Error('No connection');
      return account;
    }),
    signIn: vi.fn(async () => {}),
    leave: vi.fn(),
    isAsked: () => false,
    subscribe: () => () => {},
    answer: vi.fn(),
  };
  const onDone = vi.fn();
  render(<App course={course} source={store} account={service} lesson={lesson} onDone={onDone} />);
  for (const name of ['š', 'Check', 'Continue', 'Continue']) await press(name);
  expect(screen.getByRole('heading', { name: /day streak$/ })).toBeInTheDocument();
  return { onDone, service };
}

test.each([2, 9, 29])('after %i lessons, the next one ends with an offer to sign in', async (before) => {
  const { onDone, service } = await finishLesson({ before });
  await press('Continue');
  expect(screen.getByRole('heading', { name: 'Keep your progress' })).toBeInTheDocument();
  expect(screen.getByText(`You’ve finished ${before + 1} lessons`, { exact: false })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Not now' })).toHaveFocus();
  await press('Continue with Google');
  expect(service.signIn).toHaveBeenCalledExactlyOnceWith('/');
  expect(onDone).not.toHaveBeenCalled();
});

test('someone who signs in in another tab meanwhile isn’t asked any more', async () => {
  const { onDone, service } = await finishLesson();
  await press('Continue');
  expect(screen.getByRole('heading', { name: 'Keep your progress' })).toBeInTheDocument();
  vi.mocked(service.read).mockResolvedValue({ ...GUEST, waysToSignIn: [{ way: 'google', address: null }] });
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
});

test('“Not now” goes on', async () => {
  const { onDone, service } = await finishLesson();
  await press('Continue');
  await press('Not now');
  expect(onDone).toHaveBeenCalledOnce();
  expect(service.signIn).not.toHaveBeenCalled();
});

test.each([
  ['at other times', { before: 3 }, 0],
  ['after a practice', { kind: 'practice' as const }, 0],
  [
    'with an account',
    { account: { ...GUEST, waysToSignIn: [{ way: 'google' as const, address: null }] } },
    1,
  ],
  ['when signing in isn’t set up', { account: { ...GUEST, offered: [] } }, 1],
  ['without a connection', { account: null }, 1],
])('%s there is no offer', async (_, options, reads) => {
  const { onDone, service } = await finishLesson(options);
  await waitFor(() => expect(service.read).toHaveBeenCalledTimes(reads));
  await press('Continue');
  expect(onDone).toHaveBeenCalledOnce();
});
