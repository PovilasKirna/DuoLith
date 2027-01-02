import { useCallback, useEffect, useRef, useState } from 'react';
import { useSound } from '@/app/services';
import type { ItemId } from '@/types';
import type { Speech } from './speech';

/** So that people can read the question first, and know what to listen for. */
const TIME_TO_READ_MS = 800;

type TalkSound = {
  /** All the lines, for the usual speaker and its hint. */
  speech: Speech;
  /** The place of the line that is heard now. */
  playing: number | null;
  /** A recording didn't load, so the talk has to be shown in writing. */
  isMissing: boolean;
  sayLine(at: number): void;
};

/**
 * Plays a talk line after line, and each line alone.
 *
 * @param count How many of its lines can be heard now. What comes after a missing line would give it away.
 * @param byItself Starts it without a tap, once. When that's no longer so, it doesn't start any more.
 */
export function useTalkSound(itemId: ItemId, count: number, byItself: boolean): TalkSound {
  const sound = useSound();
  const latest = useRef(0);
  const [state, setState] = useState<Speech['state']>('quiet');
  const [plays, setPlays] = useState(0);
  const [playing, setPlaying] = useState<number | null>(null);
  const [isMissing, setIsMissing] = useState(false);

  const play = useCallback(
    async (from: number, to: number, slow = false): Promise<void> => {
      const hashes = sound
        .linesOf(itemId)
        .slice(from, to)
        .filter((hash) => hash !== null);
      const mine = ++latest.current;
      const isMine = () => mine === latest.current;
      const onLine = (at: number) => {
        if (!isMine()) return;
        setState('played');
        setPlaying(from + at);
      };
      const result = await sound.playLines(hashes, { slow, onLine });
      if (!isMine()) return;
      setPlaying(null);
      if (result === 'refused') setState('refused');
      if (result === 'missing') setIsMissing(true);
    },
    [sound, itemId],
  );
  const playAll = useCallback(
    (slow?: boolean) => {
      setPlays((before) => before + 1);
      void play(0, count, slow);
    },
    [play, count],
  );

  useEffect(() => {
    if (!byItself) return;
    // Not over a line that somebody has tapped already.
    const timer = setTimeout(() => latest.current === 0 && playAll(), TIME_TO_READ_MS);
    return () => clearTimeout(timer);
  }, [byItself, playAll]);

  return {
    speech: { state, plays, say: (_, { slow } = {}) => playAll(slow) },
    playing,
    isMissing,
    // Nobody has heard the talk yet when the device didn't let it start, so the first tap plays all of it.
    sayLine: (at) => (state === 'refused' ? playAll() : play(at, at + 1)),
  };
}
