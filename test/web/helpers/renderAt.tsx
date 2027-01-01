import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { course, load as loadFromFile } from '@test/helpers/engine';
import { fakeSound } from '@test/helpers/fakes';
import { act, render } from '@testing-library/react';
import { vi } from 'vitest';
import { AccountProvider } from '@/account/AccountProvider';
import { createAppRouter } from '@/app/router';
import {
  type Account,
  type AccountService,
  type CourseLoader,
  type Services,
  ServicesProvider,
  type Sound,
} from '@/app/services';
import { judge } from '@/engine/judge';
import { blankProgress } from '@/engine/progress';
import {
  createProgressStore,
  PROGRESS_KEY,
  type ProgressSource,
  useProgressStore,
} from '@/engine/progress-store';
import type { Progress } from '@/types';

type Options = {
  /** Finished lessons. Their lines count as learnt and are due. */
  done?: string[];
  progress?: Partial<Progress>;
  sound?: Partial<Sound>;
  load?: Partial<CourseLoader>;
  account?: AccountService;
  /** What the server said about the account while the app loaded. */
  atStart?: Account;
  /** The same, when the answer was still on its way. */
  reading?: Promise<Account>;
  switchEmailOff?: Services['switchEmailOff'];
  findMistakes?: Services['findMistakes'];
  wide?: boolean;
};

type AppProps = {
  router: ReturnType<typeof createAppRouter>;
  store: ProgressSource;
  sound: Sound;
  account: AccountService | null;
  atStart?: Account;
  reading?: Promise<Account>;
  switchEmailOff: Services['switchEmailOff'];
  findMistakes: Services['findMistakes'];
};

function App({ router, store, sound, account, atStart, reading, switchEmailOff, findMistakes }: AppProps) {
  return (
    <ServicesProvider
      services={{
        course,
        sound,
        judge,
        account,
        switchEmailOff,
        sendReport: async () => true,
        findMistakes,
        progress: useProgressStore(store),
      }}
    >
      <AccountProvider atStart={atStart} reading={reading}>
        <RouterProvider router={router} />
      </AccountProvider>
    </ServicesProvider>
  );
}

/** The real pages, course and progress at an address. Only the sound and the screen are faked. */
export async function renderAt(
  path: string,
  {
    done = [],
    progress,
    sound,
    load,
    account,
    atStart,
    reading,
    switchEmailOff = async () => {},
    findMistakes = async () => [],
    wide = false,
  }: Options = {},
) {
  const screen = { matches: wide, changed: new Set<() => void>() };
  vi.stubGlobal('matchMedia', () => ({
    matches: screen.matches,
    addEventListener: (_: string, changed: () => void) => screen.changed.add(changed),
    removeEventListener: (_: string, changed: () => void) => screen.changed.delete(changed),
  }));
  vi.stubGlobal('scrollTo', vi.fn());
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollTo = vi.fn();

  const learnt = done.flatMap((id) => course.lesson(id)?.itemIds ?? []);
  const saved: Progress = {
    ...blankProgress(),
    lessonsDone: Object.fromEntries(done.map((id) => [id, 1])),
    items: Object.fromEntries(learnt.map((id) => [id, { strength: 1, dueAt: 1 }])),
    updatedAt: done.length,
    ...progress,
  };
  localStorage.clear(); // An earlier test can have left events that weren't sent.
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(saved));
  const store = createProgressStore({ course });
  const router = createAppRouter({
    load: { ...loadFromFile, ...load },
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const voice = { ...fakeSound(), ...sound };

  // The admin panel loads later than its frame. The first test would spend its waiting time on that.
  if (path.startsWith('/admin')) await import('@/admin/panel');
  await router.load();
  render(
    <App
      router={router}
      store={store}
      sound={voice}
      account={account ?? null}
      atStart={atStart}
      reading={reading}
      switchEmailOff={switchEmailOff}
      findMistakes={findMistakes}
    />,
  );
  return {
    store,
    sound: voice,
    progress: () => store.getSnapshot(),
    path: () => router.state.location.pathname,
    go: (to: string) => act(() => router.navigate({ to })),
    makeNarrow: () =>
      act(() => {
        screen.matches = false;
        for (const changed of screen.changed) changed();
      }),
    back: () => act(() => router.history.back()),
  };
}
