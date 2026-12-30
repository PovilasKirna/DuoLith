import { Outlet } from '@tanstack/react-router';
import { createContext, useContext, useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { type AdminLine, type AdminTopic, PanelClosed, readChecks, readLines, saveChecks } from '@/api/admin';
import { browserStorage } from '@/engine/progress-store';
import { ErrorPage } from '@/pages/ErrorPage';
import { LoadingPage } from '@/pages/LoadingPage';
import { type Checkbook, createCheckbook, type Snapshot } from './checkbook';
import { useAdmin } from './useAdmin';
import { createWaitingRoom } from './waiting';

const SEND_AGAIN_MS = 30_000;

type Loaded = { lines: AdminLine[]; topics: AdminTopic[]; book: Checkbook };
const CheckContext = createContext<Loaded | null>(null);

/** Every line, and what has been said about them. */
export function useCheck(): Loaded & { said: Snapshot } {
  const loaded = useContext(CheckContext);
  if (!loaded) throw new Error('Not in Check');
  return { ...loaded, said: useSyncExternalStore(loaded.book.subscribe, loaded.book.getSnapshot) };
}

/** Loads the lines once for listening and for the list, and sends the checks. */
export function CheckData() {
  const { me, close } = useAdmin();
  const [loaded, setLoaded] = useState<Loaded | 'failed' | null>(null);

  const load = useEffectEvent(async () => {
    try {
      const [course, saved] = await Promise.all([readLines(), readChecks()]);
      const room = createWaitingRoom(browserStorage(), me.learner);
      const book = createCheckbook({ me, saved, room, send: saveChecks, read: readChecks, onClosed: close });
      void book.send(); // What waited since the last time.
      setLoaded({ ...course, book });
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else setLoaded('failed');
    }
  });
  useEffect(() => void load(), []);

  const book = loaded && loaded !== 'failed' ? loaded.book : null;
  useEffect(() => {
    if (!book) return;
    const send = () => void book.send();
    window.addEventListener('online', send);
    const timer = setInterval(send, SEND_AGAIN_MS);
    return () => {
      window.removeEventListener('online', send);
      clearInterval(timer);
    };
  }, [book]);

  if (!loaded) return <LoadingPage as="div" />;
  if (loaded === 'failed') return <ErrorPage as="div" onRetry={() => location.reload()} />;
  return (
    <CheckContext value={loaded}>
      <Outlet />
    </CheckContext>
  );
}

/** Says that nothing is lost, once sending has failed. */
export function WaitingNotice() {
  const { waiting } = useCheck().said;
  return (
    <p role="status" className="text-center text-sm text-muted empty:hidden">
      {waiting > 0 &&
        `No connection. ${waiting === 1 ? 'One answer is' : `${waiting} answers are`} waiting to be saved.`}
    </p>
  );
}
