import { useCallback, useEffect, useState } from 'react';
import {
  type Answers,
  type DecidedAnswer,
  decideAnswer,
  NotAccepted,
  PanelClosed,
  readAnswers,
  type WrongAnswer,
} from '@/api/admin';
import { useAdmin } from '../useAdmin';
import { useNews } from '../useNews';

const FAILED = 'That didn’t work. Try again.';
const CHANGED = 'Someone has changed that sentence in the meantime, so nothing was saved.';
const TOO_MUCH =
  'That didn’t fit. A sentence can have 20 other right answers, each with at most 200 letters.';
const OFF = 'The course comes from the files of the project here, so nothing has changed.';

/** Wrong answers that several people gave, and what an editor says about them. */
export function useAnswers() {
  const { close } = useAdmin();
  const { read: readNews } = useNews();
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

  async function decide(wrong: WrongAnswer | DecidedAnswer, isAccepted: boolean) {
    setBusy(true);
    setProblem(null);
    setNews(undefined);
    try {
      const answer = await decideAnswer(wrong, isAccepted);
      if (answer === 'off') setProblem(OFF);
      else if (answer === 'changed-since') setProblem(CHANGED);
      else
        setNews(
          isAccepted ? `“${wrong.given}” is right with the next release.` : `“${wrong.given}” stays wrong.`,
        );
      await Promise.all([load(), readNews()]);
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else setProblem(error instanceof NotAccepted ? TOO_MUCH : FAILED);
    } finally {
      setBusy(false);
    }
  }

  return { loaded, load, isBusy, problem, news, decide };
}
