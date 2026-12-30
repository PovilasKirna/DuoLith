import { useEffect, useEffectEvent, useState } from 'react';
import {
  type AdminLine,
  chooseRecording,
  orderRecording,
  PanelClosed,
  type RecordingOfText,
  readCredits,
  readRecordingsOf,
} from '@/api/admin';
import { useSound } from '@/app/services';
import { useCheck } from './CheckData';
import { makeRecording } from './making';
import { type HowMade, orderOf, PROBLEMS } from './order';
import { useAdmin } from './useAdmin';

type Loaded = {
  /** The newest first. */
  recordings: RecordingOfText[];
  /** Not without the key of ElevenLabs, which only the live site has. */
  canMake: boolean;
};

/** All recordings of a line's words: hearing them, making another one, and choosing the one for the course. */
export function useRecordings(line: AdminLine) {
  const { reload, noteNew } = useCheck();
  const { close } = useAdmin();
  const sound = useSound();
  const [loaded, setLoaded] = useState<Loaded | 'failed' | null>(null);
  const [busy, setBusy] = useState<'making' | 'choosing' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [news, setNews] = useState<string | null>(null);

  /** @returns Whether it went well. */
  async function attempt(what: () => Promise<unknown>, onFailed: () => void) {
    try {
      await what();
      return true;
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else onFailed();
      return false;
    }
  }

  const start = useEffectEvent(() =>
    attempt(
      async () => {
        const [recordings, { canMake }] = await Promise.all([readRecordingsOf(line.lt), readCredits()]);
        setLoaded({ recordings, canMake });
      },
      () => setLoaded('failed'),
    ),
  );
  useEffect(() => void start(), []);

  function begin(what: 'making' | 'choosing') {
    setBusy(what);
    setProblem(null);
    setNews(null);
  }

  /** @returns The hash of the new one, if there is one. */
  async function make(how: HowMade): Promise<string | null> {
    begin('making');
    let hash: string | null = null;
    await attempt(
      async () => {
        const made = await makeRecording(orderOf(how, line.lt), { send: orderRecording });
        if (made.problem) setProblem(PROBLEMS[made.problem]);
        const { recording } = made;
        if (!recording) return;
        hash = recording.hash;
        const one = { recording, addedAt: new Date().toISOString(), isSpoken: false };
        setLoaded((now) =>
          now && now !== 'failed' ? { ...now, recordings: [one, ...now.recordings] } : now,
        );
        noteNew(line);
        setNews('The new one is there.');
        void sound.playFile(recording.hash);
      },
      () => setProblem('That didn’t work. Nothing was made, and it cost nothing.'),
    );
    setBusy(null);
    return hash;
  }

  async function choose(hash: string) {
    begin('choosing');
    const isChosen = await attempt(
      () => chooseRecording(line.id, line.lt, hash),
      () => setProblem('That wasn’t saved. Check your connection and try again.'),
    );
    if (isChosen) {
      setNews('Learners hear this one now.');
      setLoaded((now) =>
        now && now !== 'failed'
          ? {
              ...now,
              recordings: now.recordings.map((one) => ({ ...one, isSpoken: one.recording.hash === hash })),
            }
          : now,
      );
      // It's saved already. If only this fails, the list is a little old.
      await attempt(reload, () => {});
    }
    setBusy(null);
  }

  return { loaded, busy, problem, news, make, choose };
}
