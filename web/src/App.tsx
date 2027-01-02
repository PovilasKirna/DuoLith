import { RouterProvider } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { AccountProvider } from './account/AccountProvider';
import { createAccountService, readAccount, takeSignInProblem } from './api/account';
import { loadCourse } from './api/course';
import { countEmailVisit, switchEmailOff } from './api/emails';
import { mistakesOn } from './api/mistakes';
import { progressServer } from './api/progress';
import { loadRecordings, loadVoiceRecordings } from './api/recordings';
import { reportsOn } from './api/reports';
import { createAppRouter } from './app/router';
import {
  type Account,
  type AccountService,
  type Course,
  type Services,
  ServicesProvider,
  type Sound,
  type SoundEffect,
} from './app/services';
import { createSound } from './audio/sound';
import { judge } from './engine/judge';
import { ASIDE, createOutbox } from './engine/outbox';
import {
  browserStorage,
  createProgressStore,
  type ProgressSource,
  useProgressStore,
} from './engine/progress-store';
import { canSync, startSync } from './engine/progress-sync';
import { vibrate } from './lib/haptics';
import { ErrorPage } from './pages/ErrorPage';
import { LoadingPage } from './pages/LoadingPage';

type Loaded = {
  course: Course;
  sound: Sound;
  account: AccountService | null;
  /** Null when it's still on its way, or couldn't be read. */
  accountAtStart: Account | null;
  /** The same question, for when its answer comes after the first page. */
  readingAccount: Promise<Account> | null;
  sendReport: Services['sendReport'];
  findMistakes: Services['findMistakes'];
  store: ProgressSource;
  router: ReturnType<typeof createAppRouter>;
};

/** The app doesn't wait longer than this for who someone is, once it has the course. */
const ACCOUNT_WAIT_MS = 500;

async function start(): Promise<Loaded> {
  const problem = takeSignInProblem();
  countEmailVisit();
  const storage = browserStorage();
  // At the same time as the course, so that no page has to add it later.
  const reading = canSync(storage) ? readAccount() : null;
  const answer = reading?.catch(() => null);
  const [{ version, course, load }, recordings, voiceRecordings] = await Promise.all([
    loadCourse(),
    loadRecordings(),
    loadVoiceRecordings(),
  ]);
  const tooLong = new Promise<null>((resolve) => setTimeout(resolve, ACCOUNT_WAIT_MS, null));
  const accountAtStart = (await Promise.race([answer, tooLong])) ?? null;
  const outbox = canSync(storage) ? createOutbox(storage) : undefined;
  const store = createProgressStore({
    course,
    courseVersion: version,
    storage,
    outbox,
    onStageEnd: () => void sync?.send(),
  });
  const sync =
    outbox &&
    startSync({ store, outbox, aside: createOutbox(storage as Storage, ASIDE), server: progressServer });
  const settings = () => store.getSnapshot().progress;
  const sound = createSound({
    course,
    recordings,
    voiceRecordings,
    effectsOn: () => settings().soundEffects,
  });
  const effect = (name: SoundEffect) => {
    sound.effect(name);
    if (settings().haptics) vibrate(name);
  };
  const router = createAppRouter({ load });
  const account = sync ? createAccountService(sync, problem) : null;
  const versioned = { sendReport: reportsOn(version), findMistakes: mistakesOn(version) };
  return {
    course,
    store,
    router,
    account,
    accountAtStart,
    readingAccount: reading,
    ...versioned,
    sound: { ...sound, effect },
  };
}

// Once for the whole app, so not inside a component.
const loading = start().catch(() => 'failed' as const);

export function App() {
  const [loaded, setLoaded] = useState<Loaded | 'failed' | null>(null);
  useEffect(() => {
    void loading.then(setLoaded);
  }, []);
  if (!loaded) return <LoadingPage />;
  if (loaded === 'failed') return <ErrorPage onRetry={() => location.reload()} />;
  return <Pages {...loaded} />;
}

function Pages({
  course,
  sound,
  account,
  accountAtStart,
  readingAccount,
  store,
  router,
  ...versioned
}: Loaded) {
  const progress = useProgressStore(store);
  const { haptics } = progress.progress;
  // The styles read this, so that buttons don't need to know about settings.
  useEffect(() => {
    document.documentElement.toggleAttribute('data-no-haptics', !haptics);
  }, [haptics]);
  return (
    <ServicesProvider services={{ course, sound, progress, judge, account, switchEmailOff, ...versioned }}>
      <AccountProvider atStart={accountAtStart} reading={readingAccount}>
        <RouterProvider router={router} />
      </AccountProvider>
    </ServicesProvider>
  );
}
