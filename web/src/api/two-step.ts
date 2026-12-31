import type { NewAuthenticator, SecondStepAnswer, SwitchedOn } from '@/app/services';
import { inTurn } from '@/engine/progress-sync';
import { api, refusal, refusalToRemove, timeout } from './client';

export async function finishSignIn(code: string): Promise<SecondStepAnswer> {
  const { data, response } = await inTurn(() =>
    api.POST('/api/account/second-step', { body: { code }, signal: timeout() }),
  );
  if (!data) throw new Error(`The second step: ${response.status}`);
  return data.result;
}

export async function startTwoSteps(learner: string): Promise<NewAuthenticator> {
  const { data, response } = await inTurn(() =>
    api.POST('/api/account/two-step/new', { params: { query: { learner } }, signal: timeout() }),
  );
  const why = refusal(response);
  if (why) return why;
  if (!data) throw new Error(`Making a secret for the app: ${response.status}`);
  return data;
}

export async function switchOnTwoSteps(learner: string, secret: string, code: string): Promise<SwitchedOn> {
  const { data, response } = await inTurn(() =>
    api.POST('/api/account/two-step', {
      params: { query: { learner } },
      body: { code, secret },
      signal: timeout(),
    }),
  );
  const why = refusal(response);
  if (why) return why;
  if (!data) throw new Error(`Switching two-step sign-in on: ${response.status}`);
  return data.result === 'on' ? { recoveryCodes: data.recoveryCodes ?? [] } : data.result;
}

export async function switchOffTwoSteps(learner: string) {
  const { response } = await inTurn(() =>
    api.DELETE('/api/account/two-step', { params: { query: { learner } }, signal: timeout() }),
  );
  const why = refusalToRemove(response);
  if (why) return why;
  if (!response.ok) throw new Error(`Switching two-step sign-in off: ${response.status}`);
  return 'off';
}
