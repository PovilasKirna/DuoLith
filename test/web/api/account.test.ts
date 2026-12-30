import { afterEach, expect, test, vi } from 'vitest';
import { createAccountService, takeSignInProblem } from '@/api/account';
import { UnsavedAnswers } from '@/app/services';
import type { ProgressSync } from '@/engine/progress-sync';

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
  const fetched = vi.fn(async () =>
    Response.json({
      learner: null,
      waysToSignIn: [],
      hasJustSignedIn: false,
      isOfferDue: false,
      hasTwoSteps: false,
      hasRole: false,
      needsSecondStep: false,
      offered: [],
    }),
  );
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
  vi.stubGlobal('fetch', async () =>
    Response.json({
      learner: null,
      waysToSignIn: [],
      hasJustSignedIn: false,
      isOfferDue: false,
      hasTwoSteps: false,
      hasRole: false,
      needsSecondStep: false,
      offered: [],
    }),
  );
  const sync = { send: async () => {}, wouldLoseSomething: () => wouldLoseSomething } as ProgressSync;
  const going = createAccountService(sync, null).signIn('/words');
  if (wouldLoseSomething) await expect(going).rejects.toThrow(UnsavedAnswers);
  else await going;
  expect(assign.mock.calls).toEqual(wouldLoseSomething ? [] : [['/api/account/google?returnTo=%2Fwords']]);
});

test('checking and sending a code wait for each other', async () => {
  const request = vi.fn(async (_: string, work: () => unknown) => work());
  vi.stubGlobal('navigator', { locks: { request } });
  vi.stubGlobal('fetch', async () => Response.json({ result: 'signed-in' }));
  const sync = { send: async () => {}, wouldLoseSomething: () => false } as ProgressSync;
  const service = createAccountService(sync, null);
  await service.sendCode('ona@example.com');
  await service.checkCode({ email: 'ona@example.com', code: '012345', mayCreate: false });
  expect(request.mock.calls.map(([name]) => name)).toEqual(['gandrius-progress', 'gandrius-progress']);
});

test('a tab whose code was replaced by another tab leaves the new one alone', async () => {
  vi.stubGlobal('navigator', { locks: { request: async (_: string, work: () => unknown) => work() } });
  const fetched = vi.fn(async (_: Request) => Response.json({ result: 'wrong', triesLeft: 4 }));
  vi.stubGlobal('fetch', fetched);
  const sync = { send: async () => {}, wouldLoseSomething: () => false } as ProgressSync;
  const tab = () => {
    const kept = fakeStorage();
    const service = createAccountService(sync, null);
    const inTab =
      <Args extends unknown[], Answer>(work: (...args: Args) => Promise<Answer>) =>
      (...args: Args) => {
        vi.stubGlobal('sessionStorage', kept);
        return work(...args);
      };
    return { send: inTab(service.sendCode), check: inTab(service.checkCode) };
  };
  vi.stubGlobal('localStorage', fakeStorage());
  const sent = { email: 'ona@example.com', code: '012345', mayCreate: false };
  const [first, second] = [tab(), tab()];

  await first.send(sent.email);
  expect(await first.check(sent)).toMatchObject({ result: 'wrong' });
  await second.send('jonas@example.com');
  fetched.mockClear();
  expect(await first.check(sent)).toEqual({ result: 'ended' });
  expect(fetched).not.toHaveBeenCalled();
  expect(await second.check(sent)).toMatchObject({ result: 'wrong' });
});

test('a full storage keeps nobody from using a code', async () => {
  vi.stubGlobal('navigator', { locks: { request: async (_: string, work: () => unknown) => work() } });
  vi.stubGlobal('fetch', async () => Response.json({ result: 'signed-in' }));
  const full = fakeStorage({ 'gandrius-code-id': 'of another tab' });
  full.setItem = () => {
    throw new DOMException('Full', 'QuotaExceededError');
  };
  vi.stubGlobal('localStorage', full);
  vi.stubGlobal('sessionStorage', fakeStorage());
  const sync = { send: async () => {}, wouldLoseSomething: () => false } as ProgressSync;
  const service = createAccountService(sync, null);
  await service.sendCode('ona@example.com');
  const answer = await service.checkCode({ email: 'ona@example.com', code: '012345', mayCreate: false });
  expect(answer).toEqual({ result: 'signed-in' });
});

test('nobody signs in with a code when that loses answers', async () => {
  const fetched = vi.fn();
  vi.stubGlobal('fetch', fetched);
  const sync = { send: async () => {}, wouldLoseSomething: () => true } as ProgressSync;
  const checking = createAccountService(sync, null).checkCode({ email: 'a', code: '1', mayCreate: false });
  await expect(checking).rejects.toThrow(UnsavedAnswers);
  expect(fetched).not.toHaveBeenCalled();
});

test.each([
  [200, { result: 'added' }, { result: 'added' }, null],
  [200, { result: 'wrong', triesLeft: 4 }, { result: 'wrong', triesLeft: 4 }, '1'],
  [403, {}, { result: 'too-long-ago' }, '1'],
  [401, {}, { result: 'signed-out' }, '1'],
  [409, {}, { result: 'signed-out' }, '1'],
])('adding an address, and the API says %i %o', async (status, body, answer, code) => {
  vi.stubGlobal('navigator', { locks: { request: async (_: string, work: () => unknown) => work() } });
  vi.stubGlobal('localStorage', fakeStorage({ 'gandrius-code-id': '1' }));
  vi.stubGlobal('sessionStorage', fakeStorage({ 'gandrius-code-id': '1' }));
  const fetched = vi.fn(async (_: Request) => Response.json(body, { status }));
  vi.stubGlobal('fetch', fetched);
  const service = createAccountService({} as ProgressSync, null);
  expect(await service.addEmail({ email: 'ona@example.com', code: '012345', learner: 'ona' })).toEqual(
    answer,
  );
  const [request] = fetched.mock.calls[0] ?? [];
  expect(request?.url).toMatch(/\/api\/account\/code\/add\?learner=ona$/);
  expect(await request?.json()).toEqual({ email: 'ona@example.com', code: '012345' });
  expect(sessionStorage.getItem('gandrius-code-id')).toBe(code);
});

test('Google hears whose account it goes to', async () => {
  const assign = vi.fn();
  vi.stubGlobal('navigator', { locks: { request: async (_: string, work: () => unknown) => work() } });
  vi.stubGlobal('location', { assign });
  vi.stubGlobal('fetch', async () => Response.json({}));
  const sync = { send: async () => {}, wouldLoseSomething: () => false } as ProgressSync;
  await createAccountService(sync, null).signIn('/settings', 'ona');
  expect(assign).toHaveBeenCalledExactlyOnceWith('/api/account/google?returnTo=%2Fsettings&addTo=ona');
});

test.each([
  ['/words?sign-in=cancelled', 'cancelled', '/words'],
  ['/?a=1&sign-in=failed#level-2', 'failed', '/?a=1#level-2'],
  ['/settings?sign-in=taken', 'taken', '/settings'],
  ['/words?sign-in=made-up', 'failed', '/words'],
  ['/words', null, '/words'],
])('%s', (address, problem, left) => {
  history.replaceState({ kept: true }, '', address);
  expect(takeSignInProblem()).toBe(problem);
  expect(location.href.replace(location.origin, '')).toBe(left);
  expect(history.state).toEqual({ kept: true });
});

function fakeStorage(start: Record<string, string> = {}): Storage {
  const kept = new Map(Object.entries(start));
  return {
    get length() {
      return kept.size;
    },
    key: (at) => [...kept.keys()][at] ?? null,
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
    clear: () => kept.clear(),
  };
}
