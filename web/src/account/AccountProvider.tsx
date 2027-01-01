import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Account, useAccountService, useProgress } from '@/app/services';
import { AccountContext } from './useAccount';

const OLD_AFTER_MS = 60_000;

type Found = { by: string | null; account: Account | 'failed' };

type Question = {
  turn: number;
  /** Who was learning here when it was asked. Undefined before the first one. */
  by: string | null | undefined;
  /** When it was asked. 0 when it failed, so that it's asked again soon. */
  at: number | null;
  answer: Promise<Account> | null;
};

const isFor = (learner: string | null, { by, account }: Found) =>
  by === learner || (account !== 'failed' && account.learner === learner);

type Props = {
  /** What the server said while the app loaded, so that the first page can show it at once. */
  atStart?: Account | null;
  /** The answer to the same question, when it was still on its way then. */
  reading?: Promise<Account> | null;
  children: ReactNode;
};

/** Asks the server who someone is, once for the whole app, and again when that can have changed. */
export function AccountProvider({ atStart = null, reading = null, children }: Props) {
  const service = useAccountService();
  const { learner } = useProgress().progress;
  const [found, setFound] = useState<Found | null>(atStart && { by: learner, account: atStart });
  const last = useRef<Question>({
    turn: 0,
    by: atStart ? learner : undefined,
    at: atStart !== null || reading !== null ? Date.now() : null,
    answer: atStart ? Promise.resolve(atStart) : reading,
  });

  const refresh = useCallback(
    async (already?: Promise<Account>) => {
      if (!service) return;
      const turn = last.current.turn + 1;
      const isOffline = navigator.onLine === false;
      const answer = already ?? (isOffline ? Promise.reject(new Error('No connection')) : service.read());
      last.current = { turn, by: learner, at: Date.now(), answer };
      const account = await answer.catch(() => 'failed' as const);
      if (turn !== last.current.turn) return; // Someone has asked again since.
      if (account === 'failed') last.current.at = 0;
      // Without an answer, what was found before is still right, as far as we know.
      setFound((before) =>
        account === 'failed' && before && isFor(learner, before) ? before : { by: learner, account },
      );
    },
    [service, learner],
  );

  const refreshIfOld = useCallback(() => {
    const { at } = last.current;
    if (at !== null && Date.now() - at > OLD_AFTER_MS) void refresh();
  }, [refresh]);

  const latest = useCallback(() => {
    if (last.current.answer === null) void refresh();
    else refreshIfOld();
    return last.current.answer ?? Promise.reject(new Error('No server'));
  }, [refresh, refreshIfOld]);

  useEffect(() => {
    const look = () => void (document.visibilityState === 'visible' && refresh());
    const { turn, by, answer } = last.current;
    // A page can have asked already, and in development this runs twice.
    if (by !== learner) {
      if (turn === 0 && answer !== null) void refresh(answer);
      else look();
    }
    // Someone new keeps their id when they sign in, so another tab can't tell by that.
    document.addEventListener('visibilitychange', look);
    addEventListener('online', look);
    return () => {
      document.removeEventListener('visibilitychange', look);
      removeEventListener('online', look);
    };
  }, [refresh, learner]);

  let account = found && isFor(learner, found) ? found.account : null;
  // Someone has just signed in or out, and their progress isn't here yet. Then it asks again.
  if (account && account !== 'failed' && account.waysToSignIn.length && account.learner !== learner)
    account = null;
  const shared = useMemo(
    () => ({ account, latest, refresh, refreshIfOld }),
    [account, latest, refresh, refreshIfOld],
  );
  return <AccountContext value={shared}>{children}</AccountContext>;
}
