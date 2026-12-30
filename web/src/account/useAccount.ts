import { useEffect, useState } from 'react';
import { type Account, useAccountService, useProgress } from '@/app/services';

type Found = { by: string | null; account: Account | 'failed' };

/** Null while it's loading, without a server, and when it isn't wanted. */
export function useAccount(isWanted = true): Account | 'failed' | null {
  const service = useAccountService();
  const { learner } = useProgress().progress;
  const [found, setFound] = useState<Found | null>(null);
  useEffect(() => {
    if (!isWanted) return;
    let isCurrent = true;
    const show = (account: Found['account']) => {
      if (isCurrent) setFound({ by: learner, account });
    };
    service?.read().then(show, () => show('failed'));
    return () => {
      isCurrent = false;
    };
  }, [service, learner, isWanted]);

  if (!found || found.by !== learner) return null;
  const { account } = found;
  // Someone has just signed in or out, and their progress isn't here yet. Then this runs again.
  if (account !== 'failed' && account.waysToSignIn.length && account.learner !== learner) return null;
  return account;
}
