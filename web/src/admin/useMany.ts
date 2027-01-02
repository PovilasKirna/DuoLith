import { useCallback, useEffect, useRef, useState } from 'react';
import {
  orderRecording,
  PanelClosed,
  type Recording,
  type RecordingOrder,
  type WhyClosed,
} from '@/api/admin';
import { normalise } from '@/engine/text';
import type { Snapshot } from './checkbook';
import type { Entry } from './entries';
import { makeRecording } from './making';
import { orderOf, PROBLEMS, priceOf, problemWith, usualWay } from './order';

/** The same words in the same voice are one recording, also when one is a line of a talk. */
const keyOf = (entry: Entry) => `${usualWay(entry).voice}: ${normalise(entry.lt)}`;

/** Those without a new one, or whose newest one sounds wrong too. Of those that share it, only the first is here. */
export function toMake(entries: Entry[], { soundOf }: Pick<Snapshot, 'soundOf'>): Entry[] {
  const seen = new Set<string>();
  const hasNewOne = ({ newRecordings, newest }: Entry) =>
    newRecordings > 0 && !(newest && soundOf(newest.hash)?.isRight === false);
  return entries.filter((entry) => {
    const key = keyOf(entry);
    if (entry.about === 'text' || hasNewOne(entry) || seen.has(key)) return false;
    if (problemWith(usualWay(entry), entry.lt)) return false;
    seen.add(key);
    return true;
  });
}

export const priceOfAll = (entries: Entry[]) =>
  entries.reduce((total, entry) => total + priceOf(usualWay(entry)), 0);

const LOST_ONE = 'The connection was gone, so it stopped. When you go on, the last one isn’t paid twice.';

type Run = { done: number; total: number; current: Entry };

type Options = {
  /** It has one more recording to choose from. */
  onMade: (entry: Entry, recording: Recording) => void;
  onClosed: (why: WhyClosed) => void;
};

/**
 * Makes one for each line, one after the other in the usual way. It goes on while someone is on another page of Check, so
 * that nobody starts a second time what's still being made.
 */
export function useMany({ onMade, onClosed }: Options) {
  const [run, setRun] = useState<Run | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notCut, setNotCut] = useState<Entry[]>([]);
  const isStopped = useRef(false);
  /** By their voice and text. Nobody knows what became of these, because the connection was gone. */
  const lost = useRef(new Map<string, RecordingOrder>());
  const stop = useCallback(() => {
    isStopped.current = true;
  }, []);
  useEffect(() => stop, [stop]);

  /** @returns Whether to go on with the next one. */
  async function makeOne(entry: Entry): Promise<boolean> {
    try {
      // One that got lost before is asked for again, and not paid twice.
      const order = lost.current.get(keyOf(entry)) ?? orderOf(usualWay(entry), entry.lt);
      const made = await makeRecording(order, { send: orderRecording, isStopped: () => isStopped.current });
      if (made) lost.current.delete(keyOf(entry));
      else lost.current.set(keyOf(entry), order);
      if (made?.recording) onMade(entry, made.recording);
      // It's paid, and the page says so. The others can still be cut.
      if (made?.problem === 'not-cut') setNotCut((before) => [...before, entry]);
      else if (made?.problem) setProblem(PROBLEMS[made.problem]);
      else if (!made) setProblem(LOST_ONE);
      return !!made && (!made.problem || made.problem === 'not-cut');
    } catch (error) {
      if (error instanceof PanelClosed) onClosed(error.why);
      else setProblem('That didn’t work, so it stopped. The last one cost nothing.');
      return false;
    }
  }

  async function start(entries: Entry[]) {
    isStopped.current = false;
    setProblem(null);
    setNotCut([]);
    for (const [done, current] of entries.entries()) {
      setRun({ done, total: entries.length, current });
      if (!(await makeOne(current)) || isStopped.current) break;
    }
    setRun(null);
  }

  return { run, problem, notCut, start, stop };
}

export type Many = ReturnType<typeof useMany>;
