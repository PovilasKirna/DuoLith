import type { AccountService, SignInProblem } from '@/app/services';
import { inTurn, type ProgressSync } from '@/engine/progress-sync';
import { api } from './client';

/**
 * Coming back from Google without success, the address says why. Takes it out, so that a refresh doesn't say it again.
 */
export function takeSignInProblem(): SignInProblem | null {
  const address = new URL(location.href);
  const problem = address.searchParams.get('sign-in');
  if (problem === null) return null;
  address.searchParams.delete('sign-in');
  history.replaceState(history.state, '', address);
  return problem === 'cancelled' ? 'cancelled' : 'failed';
}

export function createAccountService(sync: ProgressSync, problem: SignInProblem | null): AccountService {
  async function read() {
    const { data, response } = await inTurn(() =>
      api.GET('/api/account', { signal: AbortSignal.timeout(30_000) }),
    );
    if (!data) throw new Error(`Reading the account: ${response.status}`);
    return data;
  }

  return {
    problem,
    read,
    async signIn(returnTo) {
      // What the guest did last goes with them. If we can't be reached now, the browser would only show an error page.
      await sync.send();
      await read();
      if (sync.wouldLoseSomething()) throw new Error('The last answers are only in this page');
      location.assign(`/api/account/google?returnTo=${encodeURIComponent(returnTo)}`);
    },
    leave: sync.leave,
    isAsked: sync.isAsked,
    subscribe: sync.subscribe,
    answer: sync.answer,
  };
}
