import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Account, useAccountService, useProgress } from '@/app/services';
import { AccountContext } from './useAccount';

const OLD_AFTER_MS = 60_000;

type Found = { by: string | null; account: Account | 'failed' };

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
  const isKnown = useRef(atStart !== null);
  const first = useRef(reading);
  /** The number of the last question, and when it was asked. Null before the first one. */
  const last = useRef({ turn: 0, at: atStart ? Date.now() : null });

  const refresh = useCallback(
    async (answer?: Promise<Account>) => {
      if (!service) return;
      const turn = last.current.turn + 1;
      last.current = { turn, at: Date.now() };
      const isOffline = navigator.onLine === false;
      const account = isOffline ? 'failed' : await (answer ?? service.read()).catch(() => 'failed' as const);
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

  useEffect(() => {
    const look = () => void (document.visibilityState === 'visible' && refresh());
    if (isKnown.current) isKnown.current = false;
    else if (first.current !== null) void refresh(first.current);
    else look();
    first.current = null;
    // Someone new keeps their id when they sign in, so another tab can't tell by that.
    document.addEventListener('visibilitychange', look);
    addEventListener('online', look);
    return () => {
      document.removeEventListener('visibilitychange', look);
      removeEventListener('online', look);
    };
  }, [refresh]);

  let account = found && isFor(learner, found) ? found.account : null;
  // Someone has just signed in or out, and their progress isn't here yet. Then it asks again.
  if (account && account !== 'failed' && account.waysToSignIn.length && account.learner !== learner)
    account = null;
  const shared = useMemo(() => ({ account, refresh, refreshIfOld }), [account, refresh, refreshIfOld]);
  return <AccountContext value={shared}>{children}</AccountContext>;
}
