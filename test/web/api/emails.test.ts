import { afterEach, expect, test, vi } from 'vitest';
import { switchEmailOff } from '@/api/emails';

afterEach(() => vi.unstubAllGlobals());

test.each([true, false])('an email can be switched off, also without locks: %s', async (hasLocks) => {
  const request = vi.fn(async (_: string, work: () => unknown) => work());
  vi.stubGlobal('navigator', hasLocks ? { locks: { request } } : {});
  const fetched = vi.fn(async (_: Request) => new Response());
  vi.stubGlobal('fetch', fetched);
  await switchEmailOff('k-3_y', 'streak');
  const [sent] = fetched.mock.calls[0] ?? [];
  expect(sent?.method).toBe('POST');
  expect(sent?.url).toMatch(/\/api\/emails\/off\/k-3_y\/streak$/);
  expect(request).toHaveBeenCalledTimes(hasLocks ? 1 : 0);
});

test('an answer that isn’t OK is a problem', async () => {
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
  await expect(switchEmailOff('k', 'all')).rejects.toThrow('503');
});
