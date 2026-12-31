import { useCallback, useEffect, useState } from 'react';
import {
  type AdminLine,
  type CourseChanges,
  changeLine,
  goBackTo,
  type LineAnswer,
  type LineToEdit,
  PanelClosed,
  type ReleaseAnswer,
  type ReleaseSummary,
  readChanges,
  readLine,
  readReleases,
  releaseCourse,
  takeOutLine,
} from '@/api/admin';
import { useCheck } from '../CheckData';
import { useAdmin } from '../useAdmin';
import { useNews } from '../useNews';

type Loaded = { changes: CourseChanges; releases: ReleaseSummary[] };

const FAILED = 'That didn’t work. Try again.';
const CHANGED = 'Someone has changed the course in the meantime. This is how it is now, so look at it again.';
const OFF = 'The course comes from the files of the project here, so nothing has changed.';

/** What goes out next, the versions so far, and what an editor can do about both. */
export function useReleases() {
  const { close } = useAdmin();
  const { reload } = useCheck();
  const { read: readNews } = useNews();
  const [loaded, setLoaded] = useState<Loaded | 'failed' | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [news, setNews] = useState<string>();

  const load = useCallback(async () => {
    try {
      const [changes, releases] = await Promise.all([readChanges(), readReleases()]);
      setLoaded({ changes, releases });
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      // An old list would say that nothing has happened.
      else setLoaded('failed');
    }
  }, [close]);
  useEffect(() => void load(), [load]);

  /** @returns Whether it worked. If not, the reason is in `problem`. */
  async function run<T extends LineAnswer | ReleaseAnswer>(
    ask: () => Promise<T>,
    say: (answer: T) => string,
  ) {
    setBusy(true);
    setProblem(null);
    setNews(undefined);
    try {
      const answer = await ask();
      const outcome = typeof answer === 'object' ? answer.outcome : answer;
      if (outcome === 'off') setProblem(OFF);
      else if (outcome === 'changed-since') setProblem(CHANGED);
      else setNews(say(answer));
      // The other pages show the same lines. They can also wait until someone opens the panel again.
      await Promise.all([load(), reload().catch(() => {}), readNews()]);
      return outcome !== 'off' && outcome !== 'changed-since';
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else setProblem(FAILED);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const change = (line: AdminLine, ask: (now: LineToEdit) => Promise<LineAnswer>, say: string) =>
    run(
      async () => {
        // Only its place in the release changes, so the text of whoever was last stays.
        const now = await readLine(line.id);
        return now ? ask(now) : Promise.reject(new Error(`There is no line ${line.id}`));
      },
      () => say,
    );
  const out = (number: ReleaseAnswer) => `Version ${number} is live.`;

  return {
    loaded,
    load,
    isBusy,
    problem,
    news,
    /** Leaves a line out of the release, or takes it along. */
    hold: (line: AdminLine, isHeld: boolean) =>
      change(
        line,
        (now) => changeLine(now.id, now.version, now.written, isHeld),
        isHeld ? `“${line.lt}” waits for a later version.` : `“${line.lt}” goes along.`,
      ),
    bringBack: (line: AdminLine) =>
      change(line, (now) => takeOutLine(now.id, now.version, false), `“${line.lt}” stays in the course.`),
    release: (seen: string, note: string) => run(() => releaseCourse(seen, note), out),
    goBack: (number: number) => run(() => goBackTo(number), out),
  };
}

export type Releases = ReturnType<typeof useReleases>;
