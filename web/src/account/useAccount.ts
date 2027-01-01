import { useEffect, useState } from 'react';
import { type Account, useAccountService, useProgress } from '@/app/services';

type Found = { by: string | null; account: Account | 'failed' };

/**
 * Null while it's loading, without a server, and when it isn't wanted.
 * @param page For something that stays from page to page, such as the menu. It looks again on each one.
 */
export function useAccount(isWanted = true, page?: string): Account | 'failed' | null {
  const service = useAccountService();
  const { learner } = useProgress().progress;
  const [found, setFound] = useState<Found | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies(page): another page is a reason to look again
  useEffect(() => {
    if (!isWanted) return;
    let isCurrent = true;
    // What was found before is still right, as far as we know.
    const fail = () =>
      isCurrent &&
      setFound((before) => (before?.by === learner ? before : { by: learner, account: 'failed' }));
    const look = () => {
      if (!service || document.visibilityState === 'hidden') return;
      if (navigator.onLine === false) return fail();
      service.read().then((account) => isCurrent && setFound({ by: learner, account }), fail);
    };
    look();
    // Someone new keeps their id when they sign in, so another tab can't tell by that.
    document.addEventListener('visibilitychange', look);
    addEventListener('online', look);
    return () => {
      isCurrent = false;
      document.removeEventListener('visibilitychange', look);
      removeEventListener('online', look);
    };
  }, [service, learner, isWanted, page]);

  if (!found || found.by !== learner) return null;
  const { account } = found;
  // Someone has just signed in or out, and their progress isn't here yet. Then this runs again.
  if (account !== 'failed' && account.waysToSignIn.length && account.learner !== learner) return null;
  return account;
}
