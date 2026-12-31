import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type AdminLine,
  orderRecording,
  PanelClosed,
  type Recording,
  type RecordingOrder,
  type WhyClosed,
} from '@/api/admin';
import { normalise } from '@/engine/text';
import type { Snapshot } from './checkbook';
import { makeRecording } from './making';
import { orderOf, PROBLEMS, priceOf, problemWith, usualWay } from './order';

/**
 * Those without a new one, or whose newest one sounds wrong too. Lines with the same words share it, so only the first of
 * them is here.
 */
export function toMake(lines: AdminLine[], { soundOf }: Pick<Snapshot, 'soundOf'>): AdminLine[] {
  const seen = new Set<string>();
  const hasNewOne = ({ newRecordings, newest }: AdminLine) =>
    newRecordings > 0 && !(newest && soundOf(newest.hash)?.isRight === false);
  return lines.filter((line) => {
    const words = normalise(line.lt);
    if (hasNewOne(line) || seen.has(words) || problemWith(usualWay(line), line.lt)) return false;
    seen.add(words);
    return true;
  });
}

export const priceOfAll = (lines: AdminLine[]) =>
  lines.reduce((total, line) => total + priceOf(usualWay(line)), 0);

const LOST_ONE = 'The connection was gone, so it stopped. When you go on, the last one isn’t paid twice.';

type Run = { done: number; total: number; current: AdminLine };

type Options = {
  /** A line has one more recording to choose from. */
  onMade: (line: AdminLine, recording: Recording) => void;
  onClosed: (why: WhyClosed) => void;
};

/**
 * Makes one for each line, one after the other in the usual way. It goes on while someone is on another page of Check, so
 * that nobody starts a second time what's still being made.
 */
export function useMany({ onMade, onClosed }: Options) {
  const [run, setRun] = useState<Run | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notCut, setNotCut] = useState<AdminLine[]>([]);
  const isStopped = useRef(false);
  /** By their text. Nobody knows what became of these, because the connection was gone. */
  const lost = useRef(new Map<string, RecordingOrder>());
  const stop = useCallback(() => {
    isStopped.current = true;
  }, []);
  useEffect(() => stop, [stop]);

  /** @returns Whether to go on with the next one. */
  async function makeOne(line: AdminLine): Promise<boolean> {
    try {
      // One that got lost before is asked for again, and not paid twice.
      const order = lost.current.get(line.lt) ?? orderOf(usualWay(line), line.lt);
      const made = await makeRecording(order, { send: orderRecording, isStopped: () => isStopped.current });
      if (made) lost.current.delete(line.lt);
      else lost.current.set(line.lt, order);
      if (made?.recording) onMade(line, made.recording);
      // It's paid, and the page says so. The others can still be cut.
      if (made?.problem === 'not-cut') setNotCut((lines) => [...lines, line]);
      else if (made?.problem) setProblem(PROBLEMS[made.problem]);
      else if (!made) setProblem(LOST_ONE);
      return !!made && (!made.problem || made.problem === 'not-cut');
    } catch (error) {
      if (error instanceof PanelClosed) onClosed(error.why);
      else setProblem('That didn’t work, so it stopped. The last one cost nothing.');
      return false;
    }
  }

  async function start(lines: AdminLine[]) {
    isStopped.current = false;
    setProblem(null);
    setNotCut([]);
    for (const [done, current] of lines.entries()) {
      setRun({ done, total: lines.length, current });
      if (!(await makeOne(current)) || isStopped.current) break;
    }
    setRun(null);
  }

  return { run, problem, notCut, start, stop };
}

export type Many = ReturnType<typeof useMany>;
