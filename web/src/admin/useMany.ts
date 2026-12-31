import { useCallback, useEffect, useRef, useState } from 'react';
import { type AdminLine, orderRecording, PanelClosed, type RecordingOrder } from '@/api/admin';
import { normalise } from '@/engine/text';
import { useCheck } from './CheckData';
import { makeRecording } from './making';
import { orderOf, PROBLEMS, priceOf, problemWith, usualWay } from './order';
import { useAdmin } from './useAdmin';

/** Those without a new one yet. Lines with the same words share it, so only the first of them is here. */
export function toMake(lines: AdminLine[]): AdminLine[] {
  const seen = new Set<string>();
  return lines.filter((line) => {
    const words = normalise(line.lt);
    if (line.newRecordings || seen.has(words) || problemWith(usualWay(line), line.lt)) return false;
    seen.add(words);
    return true;
  });
}

export const priceOfAll = (lines: AdminLine[]) =>
  lines.reduce((total, line) => total + priceOf(usualWay(line)), 0);

const LOST_ONE = 'The connection was gone, so it stopped. When you go on, the last one isn’t paid twice.';

type Run = { done: number; total: number; current: AdminLine };

/** Makes one for each line, one after the other in the usual way. Leaving the page stops it after the one that's paid for. */
export function useMany(onEnd: () => void) {
  const { noteNew } = useCheck();
  const { close } = useAdmin();
  const [run, setRun] = useState<Run | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const isStopped = useRef(false);
  /** Nobody knows what became of it, because the connection was gone. */
  const lost = useRef<RecordingOrder | null>(null);
  const stop = useCallback(() => {
    isStopped.current = true;
  }, []);
  useEffect(() => stop, [stop]);

  /** @returns Whether to go on with the next one. */
  async function makeOne(line: AdminLine): Promise<boolean> {
    try {
      // The one that got lost the last time is asked for again, and not paid twice.
      const order = lost.current?.text === line.lt ? lost.current : orderOf(usualWay(line), line.lt);
      const made = await makeRecording(order, { send: orderRecording });
      lost.current = made ? null : order;
      if (!made) {
        setProblem(LOST_ONE);
        return false;
      }
      if (made.recording) noteNew(line);
      // This one stays on the list. The others can still be cut.
      if (!made.problem || made.problem === 'not-cut') return true;
      setProblem(PROBLEMS[made.problem]);
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else setProblem('That didn’t work, so it stopped. The last one cost nothing.');
    }
    return false;
  }

  async function start(lines: AdminLine[]) {
    isStopped.current = false;
    setProblem(null);
    for (const [done, current] of lines.entries()) {
      setRun({ done, total: lines.length, current });
      if (!(await makeOne(current)) || isStopped.current) break;
    }
    setRun(null);
    onEnd();
  }

  return { run, problem, start, stop };
}
