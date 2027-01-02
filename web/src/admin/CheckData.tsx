import { Outlet } from '@tanstack/react-router';
import { createContext, useContext, useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import {
  type AdminLine,
  type AdminTopic,
  type LineToEdit,
  PanelClosed,
  type Recording,
  readChecks,
  readLines,
  saveChecks,
} from '@/api/admin';
import { browserStorage } from '@/engine/progress-store';
import { ErrorPage } from '@/pages/ErrorPage';
import { LoadingPage } from '@/pages/LoadingPage';
import { type Checkbook, createCheckbook, type Snapshot } from './checkbook';
import { type Entry, entriesOf, mayChangeTalks, withChosen, withNew, withoutNew } from './entries';
import { useAdmin } from './useAdmin';
import { type Many, useMany } from './useMany';
import { createWaitingRoom } from './waiting';

const SEND_AGAIN_MS = 30_000;

type Course = { lines: AdminLine[]; topics: AdminTopic[]; editing: LineToEdit['editing'] };
type Loaded = Course & {
  book: Checkbook;
  /** Reads the lines and what was said about them again, after another recording was chosen. */
  reload: () => Promise<void>;
  /** A recording was made. Everything with the same words has one more to choose from. */
  noteNew: (entry: Entry, recording: Recording) => void;
  /** A new one sounds right, so learners hear it from now on. */
  noteChosen: (entry: Entry, recording: Recording) => void;
  many: Many;
  /** What there is to check, in the order of the path. */
  entries: Entry[];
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

  /** Also the lines, because an answer can choose a recording. */
  const readAgain = async () => {
    const [course, saved] = await Promise.all([readLines(), readChecks()]);
    setLoaded((now) => (now && now !== 'failed' ? { ...now, ...course } : now));
    return saved;
  };
  const load = useEffectEvent(async () => {
    try {
      const [course, saved] = await Promise.all([readLines(), readChecks()]);
      const room = createWaitingRoom(browserStorage(), me.learner);
      const book = createCheckbook({ me, saved, room, send: saveChecks, read: readAgain, onClosed: close });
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

  const change = (to: (lines: AdminLine[]) => AdminLine[]) =>
    setLoaded((now) => (now && now !== 'failed' ? { ...now, lines: to(now.lines) } : now));
  const noteNew: Loaded['noteNew'] = (entry, made) => change((lines) => withNew(lines, entry, made));
  const many = useMany({ onMade: noteNew, onClosed: close });

  if (!loaded) return <LoadingPage as="div" />;
  if (loaded === 'failed') return <ErrorPage as="div" onRetry={() => location.reload()} />;

  const noteChosen: Loaded['noteChosen'] = (entry, one) => {
    change((lines) => withChosen(lines, entry, one));
    if (mayChangeTalks(loaded.lines, entry)) loaded.book.readAgain();
  };
  const reload = async () => {
    loaded.book.load(await readAgain());
  };
  // Who can't choose one listens to what learners hear.
  const canChoose = me.rights.includes('make-recordings');
  const everyLine = canChoose ? loaded.lines : loaded.lines.map(withoutNew);
  const lines = everyLine.filter(({ isOut }) => !isOut);
  const entries = lines.flatMap(entriesOf);
  return (
    <CheckContext value={{ ...loaded, lines, entries, everyLine, reload, noteNew, noteChosen, many }}>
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
