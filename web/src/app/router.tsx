import {
  createRootRoute,
  createRoute,
  createRouter,
  Navigate,
  Outlet,
  type RouterHistory,
  redirect,
  useParams,
} from '@tanstack/react-router';
import { useState } from 'react';
import { findTopic, homeLevel } from '@/layout/coursePath';
import { Shell } from '@/layout/Shell';
import { ErrorPage } from '@/pages/ErrorPage';
import { LearnPage } from '@/pages/LearnPage';
import { LoadingPage } from '@/pages/LoadingPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PractisePage } from '@/pages/PractisePage';
import { isPracticeKind } from '@/pages/practiceKinds';
import { StandIn } from '@/pages/StandIn';
import { TopicPage } from '@/pages/TopicPage';
import { WordsPage } from '@/pages/WordsPage';
import { useCourse, useProgress } from './services';

const rootRoute = createRootRoute({ component: Outlet });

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
    const { progress, isDone } = useProgress();
    if (progress.updatedAt === 0) return <Navigate to="/welcome" replace />;
    return <Navigate to="/learn/$level" params={{ level: homeLevel(course, isDone) }} replace />;
  },
});

/* Pages with the tabs, and the side panel on wide screens. */

const shellRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'shell',
  component: function ShellLayout() {
    const course = useCourse();
    const { isDone } = useProgress();
    const params = useParams({ strict: false });
    const asked = params.topicId ?? params.level;
    const open = params.topicId
      ? findTopic(course, params.topicId)?.level.number
      : course.levels.find((each) => each.number === params.level)?.number;
    // Practise and Words belong to no level, so Learn goes back to the one that was open.
    const [level, setLevel] = useState(() => open ?? homeLevel(course, isDone));
    if (open && open !== level) setLevel(open);

    if (asked !== undefined && !open) return <NotFoundPage />;
    return (
      <Shell level={level} tabsOnPhone={!params.topicId}>
        <Outlet />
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
  component: function TopicNotes() {
    const found = findTopic(useCourse(), topicRoute.useParams().topicId);
    return found && <TopicPage topic={found.topic} level={found.level.number} />;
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

/* Full-screen pages built elsewhere. Put each real page where its <StandIn> is. */

const lessonRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/lesson/$lessonId',
  component: function LessonPlace() {
    const lesson = useCourse().lesson(lessonRoute.useParams().lessonId);
    return lesson ? <StandIn name="Lesson" /> : <NotFoundPage />;
  },
});

const practiceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/practice/$kind',
  component: function PracticePlace() {
    const { kind } = practiceRoute.useParams();
    return isPracticeKind(kind) ? <StandIn name="Practice" /> : <NotFoundPage />;
  },
});

const welcomeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/welcome',
  component: () => <StandIn name="Welcome" />,
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  shellRoute.addChildren([learnRoute, topicRoute, practiseRoute, wordsRoute]),
  lessonRoute,
  practiceRoute,
  welcomeRoute,
]);

export const createAppRouter = (history?: RouterHistory) =>
  createRouter({
    routeTree,
    history,
    defaultPendingComponent: LoadingPage,
    defaultNotFoundComponent: NotFoundPage,
    defaultErrorComponent: ({ reset }) => <ErrorPage onRetry={reset} />,
    // The path scrolls to the current lesson by itself.
    scrollRestoration: ({ location }) => !location.pathname.startsWith('/learn/'),
  });

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
