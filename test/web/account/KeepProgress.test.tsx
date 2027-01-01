import { fakeAccount, fakeCourse, fakeSound } from '@test/helpers/fakes';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { AccountProvider } from '@/account/AccountProvider';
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
import type { Lesson } from '@/types';

const sound = fakeSound();
const GUEST: Account = {
  learner: null,
  waysToSignIn: [],
  hasJustSignedIn: false,
  isOfferDue: false,
  hasTwoSteps: false,
  hasRole: false,
  needsSecondStep: false,
  offered: ['google'],
};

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
    <ServicesProvider
      services={{
        course,
        judge,
        sound,
        account,
        progress,
        switchEmailOff: vi.fn(),
        sendReport: vi.fn(),
        findMistakes: vi.fn(),
      }}
    >
      <AccountProvider>
        <LessonFlow lesson={lesson} onLeave={vi.fn()} onDone={onDone} />
      </AccountProvider>
    </ServicesProvider>
  );
}

const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));

/** Finishes a lesson with one letter, and goes on to the second page of the results. */
async function finishLesson({
  before = 0,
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
  const { service } = fakeAccount(account);
  const onDone = vi.fn();
  render(<App course={course} source={store} account={service} lesson={lesson} onDone={onDone} />);
  for (const name of ['š', 'Check', 'Continue', 'Continue']) await press(name);
  expect(screen.getByRole('heading', { name: /day streak$/ })).toBeInTheDocument();
  return { onDone, service };
}

test.each([
  [0, 'one step'],
  [3, '4 steps'],
  [11, '12 steps'],
])('after %i steps, the next one ends with an offer to sign in', async (before, finished) => {
  const { onDone, service } = await finishLesson({ before });
  await press('Continue');
  expect(screen.getByRole('heading', { name: 'Keep your progress' })).toBeInTheDocument();
  expect(screen.getByText(`You’ve finished ${finished},`, { exact: false })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Not now' })).toHaveFocus());
  await press('Continue with Google');
  expect(service.signIn).toHaveBeenCalledExactlyOnceWith('/signed-in', undefined);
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
  ['at other times', { before: 1 }],
  ['after a practice', { kind: 'practice' as const }],
  ['with an account', { account: { ...GUEST, waysToSignIn: [{ way: 'google' as const, address: null }] } }],
  ['when signing in isn’t set up', { account: { ...GUEST, offered: [] } }],
  ['without a connection', { account: null }],
])('%s there is no offer', async (_, options) => {
  const { onDone, service } = await finishLesson(options);
  await waitFor(() => expect(service.read).toHaveBeenCalledOnce());
  await press('Continue');
  expect(onDone).toHaveBeenCalledOnce();
});
