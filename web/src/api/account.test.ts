import { afterEach, expect, test, vi } from 'vitest';
import { UnsavedAnswers } from '@/app/services';
import type { ProgressSync } from '@/engine/progress-sync';
import { createAccountService, takeSignInProblem } from './account';

afterEach(() => {
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

test('reading the account waits until signing out is done', async () => {
  let start = () => {};
  const request = vi.fn(async (_: string, work: () => unknown) => {
    await new Promise<void>((done) => {
      start = done;
    });
    return work();
  });
  const fetched = vi.fn(async () => Response.json({ learner: null, waysToSignIn: [], offered: [] }));
  vi.stubGlobal('navigator', { locks: { request } });
  vi.stubGlobal('fetch', fetched);
  const reading = createAccountService({} as ProgressSync, null).read();
  await Promise.resolve();
  expect(fetched).not.toHaveBeenCalled();
  start();
  expect(await reading).toMatchObject({ learner: null });
  expect(request.mock.calls[0]?.[0]).toBe('gandrius-progress');
});

test.each([true, false])('nobody goes to Google when that loses answers: %s', async (wouldLoseSomething) => {
  const assign = vi.fn();
  vi.stubGlobal('location', { assign });
  vi.stubGlobal('navigator', { locks: { request: async (_: string, work: () => unknown) => work() } });
  vi.stubGlobal('fetch', async () => Response.json({ learner: null, waysToSignIn: [], offered: [] }));
  const sync = { send: async () => {}, wouldLoseSomething: () => wouldLoseSomething } as ProgressSync;
  const going = createAccountService(sync, null).signIn('/words');
  if (wouldLoseSomething) await expect(going).rejects.toThrow(UnsavedAnswers);
  else await going;
  expect(assign.mock.calls).toEqual(wouldLoseSomething ? [] : [['/api/account/google?returnTo=%2Fwords']]);
});

test.each([
  ['/words?sign-in=cancelled', 'cancelled', '/words'],
  ['/?a=1&sign-in=failed#level-2', 'failed', '/?a=1#level-2'],
  ['/words', null, '/words'],
])('%s', (address, problem, left) => {
  history.replaceState({ kept: true }, '', address);
  expect(takeSignInProblem()).toBe(problem);
  expect(location.href.replace(location.origin, '')).toBe(left);
  expect(history.state).toEqual({ kept: true });
});
