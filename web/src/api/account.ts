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

const timeout = () => AbortSignal.timeout(30_000);

export function createAccountService(sync: ProgressSync, problem: SignInProblem | null): AccountService {
  async function read() {
    const { data, response } = await inTurn(() => api.GET('/api/account', { signal: timeout() }));
    if (!data) throw new Error(`Reading the account: ${response.status}`);
    return data;
  }

  /** What the guest did last goes with them. The page closes after signing in, so nothing can be left only in it. */
  async function sendLastAnswers() {
    await sync.send();
    if (sync.wouldLoseSomething()) throw new Error('The last answers are only in this page');
  }

  return {
    problem,
    read,
    async signIn(returnTo) {
      // If we can't be reached now, the browser would only show an error page.
      await read();
      await sendLastAnswers();
      location.assign(`/api/account/google?returnTo=${encodeURIComponent(returnTo)}`);
    },
    async sendCode(email) {
      // In turn, because the answer to an older check can remove the cookie that a new code needs.
      const { response } = await inTurn(() =>
        api.POST('/api/account/code', { body: { email }, signal: timeout() }),
      );
      if (response.ok) return 'sent';
      if (response.status === 400) return 'no-address';
      return response.status === 429
        ? { wait: Number(response.headers.get('Retry-After')) || 60 }
        : 'not-sent';
    },
    async checkCode(sent) {
      await sendLastAnswers();
      const { data, response } = await inTurn(() =>
        api.POST('/api/account/code/check', { body: sent, signal: timeout() }),
      );
      if (!data) throw new Error(`Checking the code: ${response.status}`);
      return data;
    },
    open: (page) => location.assign(page),
    leave: sync.leave,
    isAsked: sync.isAsked,
    subscribe: sync.subscribe,
    answer: sync.answer,
  };
}
