import { useEffect, useState } from 'react';
import { type Account, useAccountService, useProgress } from '@/app/services';

type Found = { by: string | null; account: Account | 'failed' };

/**
 * Null while it's loading, without a server, and when it isn't wanted.
 * @param page For something that stays from page to page. After a failure, it looks again on the next one.
 */
export function useAccount(isWanted = true, page?: string): Account | 'failed' | null {
  const service = useAccountService();
  const { learner } = useProgress().progress;
  const [found, setFound] = useState<Found | null>(null);
  const retryOn = found?.account === 'failed' ? page : undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies(retryOn): another page is a reason to look again
  useEffect(() => {
    if (!isWanted) return;
    let isCurrent = true;
    const look = () => {
      if (document.visibilityState === 'hidden') return;
      service?.read().then(
        (account) => isCurrent && setFound({ by: learner, account }),
        // What was found before is still right, as far as we know.
        () =>
          isCurrent &&
          setFound((before) => (before?.by === learner ? before : { by: learner, account: 'failed' })),
      );
    };
    look();
    // Someone new keeps their id when they sign in, so another tab can't tell by that.
    document.addEventListener('visibilitychange', look);
    return () => {
      isCurrent = false;
      document.removeEventListener('visibilitychange', look);
    };
  }, [service, learner, isWanted, retryOn]);

  if (!found || found.by !== learner) return null;
  const { account } = found;
  // Someone has just signed in or out, and their progress isn't here yet. Then this runs again.
  if (account !== 'failed' && account.waysToSignIn.length && account.learner !== learner) return null;
  return account;
}
