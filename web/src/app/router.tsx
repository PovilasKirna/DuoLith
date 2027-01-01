import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Link,
  Navigate,
  Outlet,
  type RouterHistory,
  redirect,
  useLocation,
  useNavigate,
  useParams,
  useRouter,
} from '@tanstack/react-router';
import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AccountDialogs } from '@/account/AccountDialogs';
import { AddEmailPage } from '@/account/AddEmailPage';
import { NotificationsPage } from '@/account/NotificationsPage';
import { pageFor, type ReturnTo, readSearch } from '@/account/returnTo';
import { SignedInPage } from '@/account/SignedInPage';
import { SignInPage } from '@/account/SignInPage';
import { SigningInPage } from '@/account/SigningInPage';
import { canSwitchOff, SwitchOffPage } from '@/account/SwitchOffPage';
import { TwoStepPage } from '@/account/TwoStepPage';
import { useAccount, useFreshAccount } from '@/account/useAccount';
import { useTimeZone } from '@/account/useTimeZone';
import {
  AdminGate,
  AnswersPage,
  CheckData,
  CheckPage,
  ClaudePage,
  CoursePage,
  EditTopicPage,
  HistoryPage,
  InsightsPage,
  LinePage,
  LinesPage,
  ManyLinesPage,
  NewLinePage,
  NewTopicPage,
  PeoplePage,
  ReleasesPage,
  SoundPage,
  StartPage,
} from '@/admin/AdminGate';
import { readChoice } from '@/admin/choice';
import { readCourseSearch } from '@/admin/courseSearch';
import { readHistorySearch } from '@/admin/historySearch';
import { readInsightsSearch } from '@/admin/insights/insightsSearch';
import { toLastPlace } from '@/admin/lastPlace';
import { hasStarted } from '@/engine/progress';
import { findTopic, homeLevel, lessonsIn } from '@/layout/coursePath';
import { Shell } from '@/layout/Shell';
import { SCROLLER } from '@/layout/scroller';
import { kindName } from '@/layout/stepKind';
import { useTitle } from '@/layout/useTitle';
import { MomentProvider } from '@/moments/MomentProvider';
import { Onboarding, type OnboardingResult } from '@/onboarding/Onboarding';
import { PlacementTest } from '@/onboarding/PlacementTest';
import { EndingsPage } from '@/pages/EndingsPage';
import { ErrorPage } from '@/pages/ErrorPage';
import { isDrillForm } from '@/pages/endingNames';
import { LearnPage } from '@/pages/LearnPage';
import { LoadingPage } from '@/pages/LoadingPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PractisePage } from '@/pages/PractisePage';
import { PrivacyPage } from '@/pages/PrivacyPage';
import {
  endingPractice,
  isPracticeKind,
  type PracticeKind,
  practiceLesson,
  practiceWay,
  wordPractice,
} from '@/pages/practiceKinds';
import { SettingsPage } from '@/pages/SettingsPage';
import { TermsPage } from '@/pages/TermsPage';
import { TopicPage } from '@/pages/TopicPage';
import { WordPage } from '@/pages/WordPage';
import { WordsPage } from '@/pages/WordsPage';
import { LessonFlow } from '@/player/LessonFlow';
import { savedLesson } from '@/player/savedLesson';
import { FrontPage } from '@/site/FrontPage';
import { findPage } from '@/site/pages';
import type { DrillForm, ItemId, Lesson } from '@/types';
import { Button } from '@/ui/Button';
import { type CourseLoader, useCourse, useProgress, useSound } from './services';

/** The level that was open last. Pages without tabs replace the shell, so it can't remember that itself. */
const LastLevel = createContext<RefObject<number | null>>({ current: null });

const rootRoute = createRootRouteWithContext<{ load: CourseLoader }>()({
  component: function Root() {
    useTimeZone();
    useFreshAccount();
    const lastLevel = useRef<number | null>(null);
    return (
      <LastLevel value={lastLevel}>
        <MomentProvider>
          <Outlet />
        </MomentProvider>
      </LastLevel>
    );
  },
});

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** From the first question to the front page, so that the front page doesn't lead there again. */
    wentBack?: true;
  }
}

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: ({ location }) => {
    // Links from before the app had pages: /#level-3, and /#klase-3 before that.
    const level = location.hash.match(/^(?:level|klase)-([1-7])$/)?.[1];
    if (level) throw redirect({ to: '/learn/$level', params: { level: Number(level) }, replace: true });
  },
  component: function Home() {
    const course = useCourse();
    const store = useProgress();
    const isNew = !hasStarted(store.progress);
    const account = useAccount();
    const wentBack = useLocation({ select: ({ state }) => state.wentBack });
    if (!isNew) return <Navigate to="/learn/$level" params={{ level: homeLevel(course, store) }} replace />;
    // Someone who has just made an account doesn't have to hear what this is.
    if (!wentBack && account && account !== 'failed' && account.waysToSignIn.length)
      return <Navigate to="/welcome" replace />;
    return <Front />;
  },
});

/** The front page inside the app, for someone who comes back to it. */
function Front() {
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.title = findPage('/')?.title ?? 'Gandrius';
    // The button that they came with is gone. An open dialog has the focus already.
    if (!document.querySelector('[role=dialog]'))
      page.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <div ref={page}>
        <FrontPage />
      </div>
      <AccountDialogs />
    </>
  );
}

/* What a route loads belongs to one version of the course, which never changes. So it never gets stale. */

/** A page that couldn't be loaded. Pages with the tabs already have a `main` around them, and pass "div". */
function Failed({ as }: { as?: 'div' }) {
  const router = useRouter();
  return (
    <ErrorPage as={as} onRetry={() => router.invalidate()}>
      <Button asChild variant="secondary">
        <Link to="/">Go to Learn</Link>
      </Button>
    </ErrorPage>
  );
}

/* Pages with the tabs, and the side panel on wide screens. */

const shellRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'shell',
  component: function ShellLayout() {
    const course = useCourse();
    const store = useProgress();
    const params = useParams({ strict: false });
    const inEndings = useLocation({ select: ({ pathname }) => pathname.startsWith('/endings') });
    const asked = params.topicId ?? params.level;
    const open = params.topicId
      ? findTopic(course, params.topicId)?.level.number
      : course.levels.find((each) => each.number === params.level)?.number;
    // Practise, Words and Settings belong to no level, so Learn goes back to the one that was open.
    const lastLevel = useContext(LastLevel);
    const [level, setLevel] = useState(() => open ?? lastLevel.current ?? homeLevel(course, store));
    if (open && open !== level) setLevel(open);
    useEffect(() => {
      if (open) lastLevel.current = open;
    }, [open, lastLevel]);

    if (asked !== undefined && !open) return <NotFoundPage />;
    return (
      <Shell
        level={level}
        topBarOnPhone={params.level !== undefined}
        tabsOnPhone={!params.topicId && !params.wordId && !inEndings}
        sidePanel={!inEndings}
      >
        <Outlet />
        <AccountDialogs />
      </Shell>
    );
  },
});

const learnRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/learn/$level',
  params: {
    parse: ({ level }) => ({ level: Number(level) }),
    stringify: ({ level }) => ({ level: String(level) }),
  },
  component: function Learn() {
    const { level: number } = learnRoute.useParams();
    const level = useCourse().levels.find((each) => each.number === number);
    return level && <LearnPage level={level} />;
  },
});

const topicRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/topic/$topicId',
  loader: ({ context, params }) => context.load.topic(params.topicId),
  staleTime: Number.POSITIVE_INFINITY,
  pendingComponent: () => <LoadingPage as="div" />,
  errorComponent: () => <Failed as="div" />,
  component: function TopicNotes() {
    const notes = topicRoute.useLoaderData();
    return notes ? <TopicPage {...notes} /> : <NotFoundPage as="div" />;
  },
});

const practiseRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/practise',
  component: PractisePage,
});

const wordsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/words',
  component: WordsPage,
});

const wordRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/words/$wordId',
  loader: ({ context, params }) => context.load.word(params.wordId),
  staleTime: Number.POSITIVE_INFINITY,
  pendingComponent: () => <LoadingPage as="div" />,
  errorComponent: () => <Failed as="div" />,
  // Its type is written out, or working out the types of the routes goes in a circle.
  component: function OneWord(): ReactNode {
    const notes = wordRoute.useLoaderData();
    const { wordId } = wordRoute.useParams();
    const word = useCourse().items.find(({ id }) => id === wordId);
    return notes && word?.kind === 'word' ? (
      <WordPage key={wordId} word={word} {...notes} />
    ) : (
      <NotFoundPage as="div" />
    );
  },
});

const endingsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/endings',
  component: () => <EndingsPage />,
});

const endingRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/endings/$form',
  component: function OneEnding() {
    const { form } = endingRoute.useParams();
    return isDrillForm(form) ? <EndingsPage form={form} /> : <NotFoundPage as="div" />;
  },
});

const settingsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/settings',
  component: SettingsPage,
});

const welcomeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/welcome',
  validateSearch: ({ knows }): { knows?: 'some' } => ({ knows: knows === 'some' ? knows : undefined }),
  component: function Welcome() {
    const { knows } = welcomeRoute.useSearch();
    const { begin, progress } = useProgress();
    const course = useCourse();
    const navigate = useNavigate();
    const [isNew] = useState(!hasStarted(progress));
    const [isDone, setDone] = useState(false);
    useTitle('Getting started');

    // The server knew this learner, although the browser had forgotten them.
    if (isNew && !isDone && hasStarted(progress)) return <Navigate to="/" replace />;

    function done({ reason, dailyGoal, start }: OnboardingResult) {
      setDone(true);
      begin({ reason, dailyGoal, level: 1 });
      const [first] = course.levels.flatMap((level) => lessonsIn(level));
      if (start === 'placement') void navigate({ to: '/placement', replace: true });
      else if (first)
        void navigate({ to: '/lesson/$lessonId', params: { lessonId: first.id }, replace: true });
    }
    return (
      <>
        <Onboarding
          knowsSome={knows === 'some'}
          onBack={() => void navigate({ to: '/', state: { wentBack: true } })}
          onDone={done}
        />
        <AccountDialogs />
      </>
    );
  },
});

/* Lessons and tests fill the screen. */

/** Stays the same when the page is refreshed, and is new each time the learner comes to a page. */
const useVisit = () => useLocation({ select: (location) => location.state.__TSR_key });

const lessonRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/lesson/$lessonId',
  /** `hard` asks for the hard lesson, which only counts on the last lesson of a step or once it's done. */
  validateSearch: ({ hard }): { hard?: true } => ({ hard: hard === true || undefined }),
  loader: ({ context, params }) => context.load.lesson(params.lessonId),
  staleTime: Number.POSITIVE_INFINITY,
  component: function LessonPlace() {
    const content = lessonRoute.useLoaderData();
    const { hard } = lessonRoute.useSearch();
    const course = useCourse();
    // What was loaded can be a copy from before the steps had kinds and more than one lesson.
    const lesson = content && course.lesson(content.lesson.id);
    const topic = findTopic(course, lesson?.topicId ?? undefined);
    const navigate = useNavigate();
    const visit = useVisit();
    useTitle(topic && lesson ? `${topic.topic.name}, ${kindName[lesson.kind].toLowerCase()}` : 'Lesson');
    if (!lesson) return <NotFoundPage />;
    const toPath = () =>
      navigate({ to: '/learn/$level', params: { level: lesson.level ?? 1 }, replace: true });
    return (
      <LessonFlow
        key={`${lesson.id} ${hard}`}
        lesson={lesson}
        hard={hard}
        wrongOptions={content.wrongOptions}
        visit={visit}
        onLeave={toPath}
        onDone={toPath}
      />
    );
  },
});

const practiceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/practice/$kind',
  component: function PracticePlace() {
    const { kind } = practiceRoute.useParams();
    return isPracticeKind(kind) ? <Practice key={kind} kind={kind} /> : <NotFoundPage />;
  },
});

function Practice({ kind }: { kind: PracticeKind }) {
  const course = useCourse();
  const sound = useSound();
  const store = useProgress();
  const { lesson, visit } = usePractice(() => practiceLesson(kind, { course, sound, store }));
  const navigate = useNavigate();
  if (!lesson) return <Navigate to="/practise" replace />;
  const back = () => navigate({ to: '/practise', replace: true });
  return <LessonFlow lesson={lesson} visit={visit} way={practiceWay[kind]} onLeave={back} onDone={back} />;
}

/** The practice that was open before a refresh, or a new one. */
function usePractice(start: () => Lesson | null) {
  const course = useCourse();
  const visit = useVisit();
  const [lesson] = useState(() => (visit && savedLesson(visit, course)?.session.lesson) || start());
  useTitle('Practice');
  return { lesson, visit };
}

const wordPracticeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/words/$wordId/practice',
  loader: ({ context, params }) => context.load.word(params.wordId),
  staleTime: Number.POSITIVE_INFINITY,
  component: function WordPracticePlace(): ReactNode {
    const notes = wordPracticeRoute.useLoaderData();
    const { wordId } = wordPracticeRoute.useParams();
    const saidIn = notes?.uses.map(({ itemId }) => itemId);
    return saidIn ? <WordPractice key={wordId} wordId={wordId} saidIn={saidIn} /> : <NotFoundPage />;
  },
});

function WordPractice({ wordId, saidIn }: { wordId: ItemId; saidIn: ItemId[] }) {
  const course = useCourse();
  const store = useProgress();
  const { lesson, visit } = usePractice(() => wordPractice(wordId, saidIn, { course, store }));
  const navigate = useNavigate();
  const params = { wordId };
  if (!lesson) return <Navigate to="/words/$wordId" params={params} replace />;
  const back = () => navigate({ to: '/words/$wordId', params, replace: true });
  return <LessonFlow lesson={lesson} visit={visit} onLeave={back} onDone={back} />;
}

const endingPracticeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/endings/$form/practice',
  component: function EndingPracticePlace() {
    const { form } = endingPracticeRoute.useParams();
    return isDrillForm(form) ? <EndingPractice key={form} form={form} /> : <NotFoundPage />;
  },
});

function EndingPractice({ form }: { form: DrillForm }) {
  const course = useCourse();
  const store = useProgress();
  const { lesson, visit } = usePractice(() => endingPractice(form, { course, store }));
  const navigate = useNavigate();
  const params = { form };
  if (!lesson) return <Navigate to="/endings/$form" params={params} replace />;
  const back = () => navigate({ to: '/endings/$form', params, replace: true });
  return <LessonFlow lesson={lesson} visit={visit} onLeave={back} onDone={back} />;
}

const placementRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/placement',
  component: function PlacementPlace() {
    const course = useCourse();
    const { progress, begin } = useProgress();
    const navigate = useNavigate();
    useTitle('Placement test');
    const { start, dailyGoal } = progress;
    if (!start) return <Navigate to="/welcome" replace />;

    const toPath = (level: number) => navigate({ to: '/learn/$level', params: { level }, replace: true });
    const toFirstLesson = (number: number) => {
      const level = course.levels.find((each) => each.number === number);
      const [first] = level ? lessonsIn(level) : [];
      if (first) void navigate({ to: '/lesson/$lessonId', params: { lessonId: first.id }, replace: true });
    };
    return (
      <PlacementTest
        onPlaced={(level) => begin({ reason: start.reason, dailyGoal, level })}
        onStart={toFirstLesson}
        onSeePath={toPath}
        onQuit={() => toPath(start.level)}
      />
    );
  },
});

/** Back to where the link was. Someone who opened the page directly goes to this one. */
function useBack(page: ReturnTo = '/') {
  const navigate = useNavigate();
  const router = useRouter();
  return () => (router.history.canGoBack() ? router.history.back() : void navigate({ to: page }));
}

const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/privacy',
  component: function PrivacyPlace() {
    return <PrivacyPage onBack={useBack()} />;
  },
});

const termsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/terms',
  component: function TermsPlace() {
    return <TermsPage onBack={useBack()} />;
  },
});

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sign-in',
  validateSearch: readSearch,
  component: function SignInPlace() {
    const page = pageFor(signInRoute.useSearch());
    return <SignInPage returnTo={page} onBack={useBack(page)} />;
  },
});

const signedInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/signed-in',
  validateSearch: readSearch,
  component: function SignedInPlace() {
    const page = pageFor(signedInRoute.useSearch());
    const navigate = useNavigate();
    return <SignedInPage returnTo={page} onDone={() => void navigate({ to: page, replace: true })} />;
  },
});

const addEmailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/email',
  component: function AddEmailPlace() {
    const navigate = useNavigate();
    return <AddEmailPage onDone={() => void navigate({ to: '/settings/sign-in', replace: true })} />;
  },
});

const signingInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/sign-in',
  component: function SigningInPlace() {
    const navigate = useNavigate();
    return (
      <>
        <SigningInPage onBack={() => void navigate({ to: '/settings', replace: true })} />
        <AccountDialogs />
      </>
    );
  },
});

const notificationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/notifications',
  component: function NotificationsPlace() {
    const navigate = useNavigate();
    return (
      <>
        <NotificationsPage onBack={() => void navigate({ to: '/settings', replace: true })} />
        <AccountDialogs />
      </>
    );
  },
});

const twoStepRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/two-step',
  component: function TwoStepPlace() {
    const navigate = useNavigate();
    return <TwoStepPage onDone={() => void navigate({ to: '/settings/sign-in', replace: true })} />;
  },
});

/** Where the links in the emails lead. */
const switchOffRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/emails/off/$key/$kind',
  component: function SwitchOffPlace() {
    const { key, kind } = switchOffRoute.useParams();
    return canSwitchOff(kind) ? (
      <SwitchOffPage key={`${key} ${kind}`} offKey={key} kind={kind} />
    ) : (
      <NotFoundPage />
    );
  },
});

/* The admin panel. Its code only comes once the server has said that someone may use it. */

const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  component: AdminGate,
  // A new version can have replaced the files of this one.
  errorComponent: () => <ErrorPage onRetry={() => location.reload()} />,
});

/** The start, checking and the course have the same lines, so they're only loaded once. */
const linesRoute = createRoute({ getParentRoute: () => adminRoute, id: 'lines', component: CheckData });

const adminHomeRoute = createRoute({
  getParentRoute: () => linesRoute,
  path: '/',
  beforeLoad: () => {
    const place = toLastPlace();
    if (place) throw place;
  },
  component: StartPage,
});

const courseRoute = createRoute({
  getParentRoute: () => linesRoute,
  path: '/course',
  validateSearch: readCourseSearch,
});

const courseHomeRoute = createRoute({ getParentRoute: () => courseRoute, path: '/', component: CoursePage });

const lineRoute = createRoute({
  getParentRoute: () => courseRoute,
  path: '/line/$lineId',
  component: LinePage,
});

const newLineRoute = createRoute({ getParentRoute: () => courseRoute, path: '/add', component: NewLinePage });

const manyLinesRoute = createRoute({
  getParentRoute: () => courseRoute,
  path: '/add-many',
  component: ManyLinesPage,
});

const newTopicRoute = createRoute({
  getParentRoute: () => courseRoute,
  path: '/new-topic',
  component: NewTopicPage,
});

const topicPageRoute = createRoute({
  getParentRoute: () => courseRoute,
  path: '/topic/$topicId',
  component: EditTopicPage,
});

const checkRoute = createRoute({
  getParentRoute: () => linesRoute,
  path: '/check',
  validateSearch: readChoice,
});

const checkOneRoute = createRoute({ getParentRoute: () => checkRoute, path: '/', component: CheckPage });

const checkListRoute = createRoute({ getParentRoute: () => checkRoute, path: '/list', component: LinesPage });

const releasesRoute = createRoute({
  getParentRoute: () => linesRoute,
  path: '/releases',
  component: ReleasesPage,
});

const answersRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/answers',
  component: AnswersPage,
});

const insightsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/insights',
  validateSearch: readInsightsSearch,
  component: InsightsPage,
});

const peopleRoute = createRoute({ getParentRoute: () => adminRoute, path: '/people', component: PeoplePage });

const historyRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/history',
  validateSearch: readHistorySearch,
  component: HistoryPage,
});

const claudeRoute = createRoute({ getParentRoute: () => adminRoute, path: '/claude', component: ClaudePage });

const soundRoute = createRoute({
  getParentRoute: () => checkRoute,
  path: '/sound/$lineId',
  component: SoundPage,
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  shellRoute.addChildren([
    learnRoute,
    topicRoute,
    practiseRoute,
    wordsRoute,
    wordRoute,
    endingsRoute,
    endingRoute,
    settingsRoute,
  ]),
  privacyRoute,
  termsRoute,
  lessonRoute,
  practiceRoute,
  wordPracticeRoute,
  endingPracticeRoute,
  placementRoute,
  welcomeRoute,
  signInRoute,
  signedInRoute,
  addEmailRoute,
  notificationsRoute,
  signingInRoute,
  twoStepRoute,
  switchOffRoute,
  adminRoute.addChildren([
    linesRoute.addChildren([
      adminHomeRoute,
      courseRoute.addChildren([
        courseHomeRoute,
        lineRoute,
        newLineRoute,
        manyLinesRoute,
        newTopicRoute,
        topicPageRoute,
      ]),
      checkRoute.addChildren([checkOneRoute, checkListRoute, soundRoute]),
      releasesRoute,
    ]),
    answersRoute,
    insightsRoute,
    peopleRoute,
    historyRoute,
    claudeRoute,
  ]),
]);

type Options = { load: CourseLoader; history?: RouterHistory };

export const createAppRouter = ({ load, history }: Options) =>
  createRouter({
    routeTree,
    history,
    context: { load },
    defaultPendingComponent: LoadingPage,
    defaultPendingMs: 300,
    defaultPendingMinMs: 0,
    defaultNotFoundComponent: () => <NotFoundPage />,
    defaultErrorComponent: () => <Failed />,
    scrollToTopSelectors: [SCROLLER],
    // The path scrolls to the current lesson by itself.
    scrollRestoration: ({ location }) => !location.pathname.startsWith('/learn/'),
  });

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
