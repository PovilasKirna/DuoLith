import { useLocation } from '@tanstack/react-router';
import { createContext, useContext, useEffect, useEffectEvent } from 'react';
import type { Account } from '@/app/services';

export type SharedAccount = {
  account: Account | 'failed' | null;
  /**
   * What the server said last, or is about to say. Also before the progress of this account is here. Throws when that
   * failed.
   */
  latest: () => Promise<Account>;
  /** After a change to the account. Resolves when the pages have the answer. Without a connection nothing changes. */
  refresh: () => Promise<void>;
  /** Only when the last answer is from a while ago, or there was none. */
  refreshIfOld: () => void;
};

/** From `AccountProvider`. */
export const AccountContext = createContext<SharedAccount | null>(null);

function useShared() {
  const shared = useContext(AccountContext);
  if (!shared) throw new Error('No account here. Wrap this in AccountProvider');
  return shared;
}

/** Who someone is. The whole app shares one answer. Null while it's loading, and without a server. */
export const useAccount = () => useShared().account;
export const useLatestAccount = () => useShared().latest;
export const useRefreshAccount = () => useShared().refresh;

/** Another page is a reason to look again: someone can have been given a role meanwhile. */
export function useFreshAccount() {
  const page = useLocation({ select: ({ pathname }) => pathname });
  const look = useEffectEvent(useShared().refreshIfOld);
  // biome-ignore lint/correctness/useExhaustiveDependencies(page): it runs for each page
  useEffect(() => look(), [page]);
}
