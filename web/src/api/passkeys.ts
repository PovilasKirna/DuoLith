import type { AddPasskeyAnswer, PasskeySignIn } from '@/app/services';
import { inTurn } from '@/engine/progress-sync';
import { api } from './client';

const timeout = () => AbortSignal.timeout(30_000);

/** Browsers without these functions are from before 2025, and have the other ways to sign in. */
export const canUsePasskeys = () =>
  'PublicKeyCredential' in window &&
  'parseCreationOptionsFromJSON' in PublicKeyCredential &&
  'parseRequestOptionsFromJSON' in PublicKeyCredential;

/**
 * A question replaces the one before it, also that of another tab, because they share a cookie. So the tab that asks last
 * takes over, and the window of the other one closes. Waiting for that one could take forever.
 * @param work Stops when the signal says that another tab has taken over.
 */
const takingOver = <T>(work: (signal: AbortSignal) => Promise<T>) =>
  new Promise<T>((resolve, reject) => {
    const controller = new AbortController();
    navigator.locks
      .request('gandrius-passkey', { steal: true }, () => work(controller.signal).then(resolve, reject))
      .catch(() => controller.abort());
  });

/**
 * Opens the browser's own window. The other tabs don't wait for the learner, only for the requests before and after it.
 * @returns What the API gets, or why there's nothing. Browsers don't say whether someone closed the window, took too long,
 * or has no passkey here.
 */
async function ask(open: () => Promise<Credential | null>): Promise<object | 'cancelled' | 'already-there'> {
  try {
    const credential = await open();
    return credential instanceof PublicKeyCredential ? credential.toJSON() : 'cancelled';
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') return 'cancelled';
    if (name === 'InvalidStateError') return 'already-there';
    throw error;
  }
}

export const signInWithPasskey = () => takingOver(signIn);

async function signIn(signal: AbortSignal): Promise<PasskeySignIn> {
  const question = await inTurn(() => api.POST('/api/account/passkeys/question', { signal: timeout() }));
  if (!question.data) throw new Error(`Asking for a passkey: ${question.response.status}`);
  const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(
    question.data.options as PublicKeyCredentialRequestOptionsJSON,
  );
  const credential = await ask(() => navigator.credentials.get({ publicKey, signal }));
  if (typeof credential === 'string') return 'cancelled';
  const answered = await inTurn(async () =>
    signal.aborted
      ? null
      : api.POST('/api/account/passkeys/sign-in', { body: { credential }, signal: timeout() }),
  );
  if (!answered) return 'cancelled';
  const { data, response } = answered;
  if (!data) throw new Error(`Signing in with a passkey: ${response.status}`);
  return data.result;
}

/** Why the API won't change the account. Null when it's something else. */
const refusal = ({ status }: Response) =>
  status === 403 ? 'too-long-ago' : status === 401 || status === 409 ? 'signed-out' : null;

export const addPasskey = (learner: string) => takingOver((signal) => add(learner, signal));

async function add(learner: string, signal: AbortSignal): Promise<AddPasskeyAnswer> {
  const params = { query: { learner } };
  const question = await inTurn(() => api.POST('/api/account/passkeys/new', { params, signal: timeout() }));
  if (!question.data) {
    const why = refusal(question.response);
    if (why) return why;
    throw new Error(`Asking for a new passkey: ${question.response.status}`);
  }
  const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON(
    question.data.options as PublicKeyCredentialCreationOptionsJSON,
  );
  const credential = await ask(() => navigator.credentials.create({ publicKey, signal }));
  if (typeof credential === 'string') return credential;
  const answered = await inTurn(async () =>
    signal.aborted
      ? null
      : api.POST('/api/account/passkeys', { params, body: { credential }, signal: timeout() }),
  );
  if (!answered) return 'cancelled';
  const { data, response } = answered;
  const why = refusal(response);
  if (why) return why;
  if (!data) throw new Error(`Adding the passkey: ${response.status}`);
  return data.result;
}

export async function answerOffer(learner: string) {
  const params = { query: { learner } };
  const { response } = await inTurn(() => api.POST('/api/account/offer', { params, signal: timeout() }));
  if (!response.ok) throw new Error(`Answering the offer: ${response.status}`);
}

export async function readPasskeys() {
  const { data, response } = await inTurn(() => api.GET('/api/account/passkeys', { signal: timeout() }));
  if (response.status === 401) return [];
  if (!data) throw new Error(`Reading the passkeys: ${response.status}`);
  return data;
}

export async function removePasskey(learner: string, id: string) {
  const { response } = await inTurn(() =>
    api.DELETE('/api/account/passkeys/{id}', {
      params: { path: { id }, query: { learner } },
      signal: timeout(),
    }),
  );
  const why = refusal(response);
  if (why) return why;
  if (!response.ok) throw new Error(`Removing the passkey: ${response.status}`);
  return 'removed';
}
