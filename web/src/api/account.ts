import { type AccountService, type SignInProblem, UnsavedAnswers } from '@/app/services';
import { inTurn, type ProgressSync } from '@/engine/progress-sync';
import { api, timeout } from './client';
import { readEmails, saveEmails, tellTimeZone } from './emails';
import { forgetCode, markCodeSent, wasReplaced } from './latest-code';
import {
  addPasskey,
  answerOffer,
  canUsePasskeys,
  readPasskeys,
  removePasskey,
  signInWithPasskey,
} from './passkeys';
import { finishSignIn, startTwoSteps, switchOffTwoSteps, switchOnTwoSteps } from './two-step';

const PROBLEMS = ['cancelled', 'not-added', 'taken', 'has-another', 'too-long-ago'] as const;

/**
 * Coming back from Google without success, the address says why. Takes it out, so that a refresh doesn't say it again.
 */
export function takeSignInProblem(): SignInProblem | null {
  const address = new URL(location.href);
  const problem = address.searchParams.get('sign-in');
  if (problem === null) return null;
  address.searchParams.delete('sign-in');
  history.replaceState(history.state, '', address);
  return PROBLEMS.find((known) => known === problem) ?? 'failed';
}

/** Who the cookie of this browser belongs to. Throws without a connection. */
export async function readAccount() {
  const { data, response } = await inTurn(() => api.GET('/api/account', { signal: timeout() }));
  if (!data) throw new Error(`Reading the account: ${response.status}`);
  return data;
}

export function createAccountService(sync: ProgressSync, problem: SignInProblem | null): AccountService {
  /** What the guest did last goes with them. The page closes after signing in, so nothing can be left only in it. */
  async function sendLastAnswers() {
    await sync.send();
    if (sync.wouldLoseSomething()) throw new UnsavedAnswers();
  }

  return {
    problem,
    read: readAccount,
    async signIn(returnTo, addTo) {
      // If we can't be reached now, the browser would only show an error page.
      await readAccount();
      await sendLastAnswers();
      const query = new URLSearchParams({ returnTo, ...(addTo && { addTo }) });
      location.assign(`/api/account/google?${query}`);
    },
    async sendCode(email) {
      // In turn, because the answer to an older check can remove the cookie that a new code needs.
      const response = await inTurn(async () => {
        const answer = await api.POST('/api/account/code', { body: { email }, signal: timeout() });
        if (answer.response.ok) markCodeSent();
        return answer.response;
      });
      if (response.ok) return 'sent';
      if (response.status === 400) return 'no-address';
      return response.status === 429
        ? { wait: Number(response.headers.get('Retry-After')) || 60 }
        : 'not-sent';
    },
    async checkCode(sent) {
      await sendLastAnswers();
      return inTurn(async () => {
        // Otherwise these digits would use up the tries of the new code.
        if (wasReplaced()) return { result: 'ended' };
        const { data, response } = await api.POST('/api/account/code/check', {
          body: sent,
          signal: timeout(),
        });
        if (!data) throw new Error(`Checking the code: ${response.status}`);
        if (data.result !== 'wrong' && data.result !== 'no-account') forgetCode();
        return data;
      });
    },
    addEmail: ({ learner, ...sent }) =>
      inTurn(async () => {
        if (wasReplaced()) return { result: 'ended' };
        const { data, response } = await api.POST('/api/account/code/add', {
          params: { query: { learner } },
          body: sent,
          signal: timeout(),
        });
        if (response.status === 403) return { result: 'too-long-ago' };
        if (response.status === 401 || response.status === 409) return { result: 'signed-out' };
        if (!data) throw new Error(`Adding the address: ${response.status}`);
        if (data.result !== 'wrong') forgetCode();
        return data;
      }),
    canUsePasskeys,
    passkeys: readPasskeys,
    async signInWithPasskey() {
      await sendLastAnswers();
      return signInWithPasskey();
    },
    addPasskey,
    answerOffer,
    removePasskey,
    async finishSignIn(code) {
      await sendLastAnswers();
      return finishSignIn(code);
    },
    startTwoSteps,
    switchOnTwoSteps,
    switchOffTwoSteps,
    readEmails,
    saveEmails,
    tellTimeZone,
    open: (page) => location.assign(page),
    leave: sync.leave,
    isAsked: sync.isAsked,
    subscribe: sync.subscribe,
    answer: sync.answer,
  };
}
