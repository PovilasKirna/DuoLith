import { Outlet } from '@tanstack/react-router';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { type Me, PanelClosed, readMe, type WhyClosed } from '@/api/admin';
import { ErrorPage } from '@/pages/ErrorPage';
import { LoadingPage } from '@/pages/LoadingPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { OpenPanelPage } from './OpenPanelPage';
import { AdminContext } from './useAdmin';

/* The rest of the panel is only loaded for people who may use it. */
const panel = () => import('./panel');
const AdminFrame = lazy(async () => ({ default: (await panel()).AdminFrame }));
export const AnswersPage = lazy(async () => ({ default: (await panel()).AnswersPage }));
export const CheckData = lazy(async () => ({ default: (await panel()).CheckData }));
export const CheckPage = lazy(async () => ({ default: (await panel()).CheckPage }));
export const ClaudePage = lazy(async () => ({ default: (await panel()).ClaudePage }));
export const CoursePage = lazy(async () => ({ default: (await panel()).CoursePage }));
export const LinePage = lazy(async () => ({ default: (await panel()).LinePage }));
export const EditTopicPage = lazy(async () => ({ default: (await panel()).EditTopicPage }));
export const NewTopicPage = lazy(async () => ({ default: (await panel()).NewTopicPage }));
export const ManyLinesPage = lazy(async () => ({ default: (await panel()).ManyLinesPage }));
export const NewLinePage = lazy(async () => ({ default: (await panel()).NewLinePage }));
export const HistoryPage = lazy(async () => ({ default: (await panel()).HistoryPage }));
export const InsightsPage = lazy(async () => ({ default: (await panel()).InsightsPage }));
export const LinesPage = lazy(async () => ({ default: (await panel()).LinesPage }));
export const PeoplePage = lazy(async () => ({ default: (await panel()).PeoplePage }));
export const ReleasesPage = lazy(async () => ({ default: (await panel()).ReleasesPage }));
export const SoundPage = lazy(async () => ({ default: (await panel()).SoundPage }));
export const StartPage = lazy(async () => ({ default: (await panel()).StartPage }));

/** Asks the server who this is. Someone without a role gets the page for an unknown address. */
export function AdminGate() {
  const [found, setFound] = useState<Me | WhyClosed | 'failed' | null>(null);
  const read = useCallback(() => {
    readMe().then(setFound, (error) => setFound(error instanceof PanelClosed ? error.why : 'failed'));
  }, []);
  useEffect(read, [read]);

  if (!found) return <LoadingPage />;
  if (found === 'no-role') return <NotFoundPage />;
  if (found === 'sign-in') return <OpenPanelPage />;
  if (found === 'failed')
    return (
      <ErrorPage
        onRetry={() => {
          setFound(null);
          read();
        }}
      />
    );
  return (
    <AdminContext value={{ me: found, close: setFound }}>
      <Suspense fallback={<LoadingPage />}>
        <AdminFrame>
          <Outlet />
        </AdminFrame>
      </Suspense>
    </AdminContext>
  );
}
