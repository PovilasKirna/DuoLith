import { useCallback, useEffect, useState } from 'react';
import { endKey, type Key, makeKey, PanelClosed, readKeys } from '@/api/admin';
import { useAdmin } from './useAdmin';

const FAILED = 'That didn’t work. Try again.';

/** The keys for Claude, and what an admin can do with them. */
export function useKeys() {
  const { me, close } = useAdmin();
  const [loaded, setLoaded] = useState<Key[] | 'failed' | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | 'sign-in-again' | null>(null);

  const load = useCallback(
    () =>
      readKeys().then(setLoaded, (error) => {
        if (error instanceof PanelClosed) close(error.why);
        // An old list would say that nothing has changed.
        else setLoaded('failed');
      }),
    [close],
  );
  useEffect(() => void load(), [load]);

  /** @returns Null when it didn't work. Then the reason is in `problem`. */
  async function run<T>(ask: () => Promise<T>): Promise<T | null> {
    setBusy(true);
    setProblem(null);
    try {
      return await ask();
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else setProblem(FAILED);
      return null;
    } finally {
      setBusy(false);
    }
  }

  return {
    loaded,
    load,
    isBusy,
    problem,
    forget: () => setProblem(null),

    /** @returns The key itself, which nobody can read again. Or null, with the reason in `problem`. */
    async make(name: string): Promise<string | null> {
      const made = await run(() => makeKey(me.learner, name.trim()));
      if (made === 'sign-in-again') setProblem(made);
      if (!made || made === 'sign-in-again') return null;
      // Not by loading the list again. If that failed, the page would show an error in the place of the key.
      setLoaded((keys) => (Array.isArray(keys) ? [made.key, ...keys] : keys));
      return made.secret;
    },

    /** @returns Whether it has ended. */
    async end(key: Key): Promise<boolean> {
      const isEnded = (await run(() => endKey(key.id).then(() => true))) ?? false;
      if (isEnded) setLoaded((keys) => (Array.isArray(keys) ? keys.filter(({ id }) => id !== key.id) : keys));
      return isEnded;
    },
  };
}

export type KeyActions = ReturnType<typeof useKeys>;
