import {
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useCourse, useSound } from '@/app/services';
import { plain } from '@/engine/text';
import type { ItemId, Step, Verdict } from '@/types';

/*
 * When a line is spoken without a tap on the speaker:
 *   letter, tapHear, heard typing, word, meaning,
 *   syllables, pair, heard number                  once, when the exercise opens
 *   sentence, typing                               once, after the answer
 *   talk, reply                                    all its lines, a moment after the exercise opens
 *   picture                                        the word you pick; after a wrong pick, the right one
 *   ending, match                                  never
 */

/** Exercises that can't be done without sound. */
export const isListening = (step: Step) =>
  step.type === 'letter' ||
  step.type === 'tapHear' ||
  ('heard' in step && step.heard) ||
  ('way' in step && step.way === 'heard');

/** The line to say once the answer is checked. */
export function lineAfterAnswer(step: Step, verdict: Verdict): ItemId | null {
  if (step.type === 'sentence' || (step.type === 'typing' && !step.heard)) return step.itemId;
  if (step.type === 'picture' && !verdict.ok) return step.itemId;
  return null;
}

type LastLine = { text: string; byItself: boolean };
const LastLineContext = createContext<RefObject<LastLine | null> | null>(null);

/** Remembers the last spoken line from one exercise to the next, so that none is played twice in a row by itself. */
export function SpeechMemory({ children }: { children: ReactNode }) {
  const last = useRef<LastLine | null>(null);
  return <LastLineContext value={last}>{children}</LastLineContext>;
}

/** `refused`: the device wouldn't play it. `repeat`: held back, because it was the last line played by itself. */
type SpeechState = 'quiet' | 'played' | 'refused' | 'repeat';

export type Speech = {
  state: SpeechState;
  /** Goes up with every play, to start the speaker's pulse again. */
  plays: number;
  say(id: ItemId, options?: { slow?: boolean; byItself?: boolean }): void;
};

export function useSpeech(): Speech {
  const sound = useSound();
  const course = useCourse();
  const own = useRef<LastLine | null>(null);
  const last = useContext(LastLineContext) ?? own;
  const latest = useRef(0);
  const [state, setState] = useState<SpeechState>('quiet');
  const [plays, setPlays] = useState(0);

  const say = useCallback<Speech['say']>(
    async (id, { slow = false, byItself = false } = {}) => {
      if (!sound.canHear(id)) return;
      const text = plain(course.item(id).lt);
      if (byItself && last.current?.byItself && last.current.text === text) {
        setState('repeat');
        return;
      }
      const line = { text, byItself };
      const turn = ++latest.current;
      last.current = line;
      setState('played');
      setPlays((count) => count + 1);
      const played = await (slow ? sound.say(id, { slow }) : sound.say(id));
      if (played || turn !== latest.current) return;
      if (last.current === line) last.current = null;
      setState('refused');
    },
    [sound, course, last],
  );
  return { state, plays, say };
}

/** Says a line by itself, once, after `delay` milliseconds. */
export function useSayOnce(speech: Speech, id: ItemId | null, delay = 0) {
  const { say } = speech;
  useEffect(() => {
    if (!id) return;
    const timer = setTimeout(() => say(id, { byItself: true }), delay);
    return () => clearTimeout(timer);
  }, [say, id, delay]);
}
