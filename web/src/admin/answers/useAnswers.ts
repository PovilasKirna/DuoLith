import { useCallback, useEffect, useState } from 'react';
import { type Answers, decideAnswer, PanelClosed, readAnswers } from '@/api/admin';
import { useAdmin } from '../useAdmin';

const FAILED = 'That didn’t work. Try again.';
const CHANGED = 'Someone has changed that sentence in the meantime, so nothing was saved.';
const OFF = 'The course comes from the files of the project here, so nothing has changed.';

/** Wrong answers that several people gave, and what an editor says about them. */
export function useAnswers() {
  const { close } = useAdmin();
  const [loaded, setLoaded] = useState<Answers | 'failed' | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [news, setNews] = useState<string>();

  const load = useCallback(
    () =>
      readAnswers().then(setLoaded, (error) => {
        if (error instanceof PanelClosed) close(error.why);
        // An old list would say that nothing has changed.
        else setLoaded('failed');
      }),
    [close],
  );
  useEffect(() => void load(), [load]);

  async function decide(lineId: string, given: string, isAccepted: boolean) {
    setBusy(true);
    setProblem(null);
    setNews(undefined);
    try {
      const answer = await decideAnswer(lineId, given, isAccepted);
      if (answer === 'off') setProblem(OFF);
      else if (answer === 'changed-since') setProblem(CHANGED);
      else setNews(isAccepted ? `“${given}” is right with the next release.` : `“${given}” stays wrong.`);
      await load();
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else setProblem(FAILED);
    } finally {
      setBusy(false);
    }
  }

  return { loaded, load, isBusy, problem, news, decide };
}
