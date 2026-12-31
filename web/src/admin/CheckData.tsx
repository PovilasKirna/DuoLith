import { Outlet } from '@tanstack/react-router';
import { createContext, useContext, useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import {
  type AdminLine,
  type AdminTopic,
  type LineToEdit,
  PanelClosed,
  readChecks,
  readLines,
  saveChecks,
} from '@/api/admin';
import { browserStorage } from '@/engine/progress-store';
import { normalise } from '@/engine/text';
import { ErrorPage } from '@/pages/ErrorPage';
import { LoadingPage } from '@/pages/LoadingPage';
import { type Checkbook, createCheckbook, type Snapshot } from './checkbook';
import { useAdmin } from './useAdmin';
import { type Many, useMany } from './useMany';
import { createWaitingRoom } from './waiting';

const SEND_AGAIN_MS = 30_000;

type Course = { lines: AdminLine[]; topics: AdminTopic[]; editing: LineToEdit['editing'] };
type Loaded = Course & {
  book: Checkbook;
  /** Reads the lines and what was said about them again, after another recording was chosen. */
  reload: () => Promise<void>;
  /** A recording was made. All lines with the same words have one more to choose from. */
  noteNew: (line: AdminLine) => void;
  many: Many;
  /** Also the ones that were taken out, which nobody has to check. */
  everyLine: AdminLine[];
};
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
  const [loaded, setLoaded] = useState<(Course & { book: Checkbook }) | 'failed' | null>(null);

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

  const noteNew = (made: AdminLine) => {
    const isSame = ({ lt }: AdminLine) => normalise(lt) === normalise(made.lt);
    const more = (line: AdminLine) =>
      isSame(line) ? { ...line, newRecordings: line.newRecordings + 1 } : line;
    setLoaded((now) => (now && now !== 'failed' ? { ...now, lines: now.lines.map(more) } : now));
  };
  const many = useMany({ onMade: noteNew, onClosed: close });

  if (!loaded) return <LoadingPage as="div" />;
  if (loaded === 'failed') return <ErrorPage as="div" onRetry={() => location.reload()} />;

  const reload = async () => {
    const [course, saved] = await Promise.all([readLines(), readChecks()]);
    loaded.book.load(saved);
    setLoaded({ ...course, book: loaded.book });
  };
  const lines = loaded.lines.filter(({ isOut }) => !isOut);
  return (
    <CheckContext value={{ ...loaded, lines, everyLine: loaded.lines, reload, noteNew, many }}>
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
