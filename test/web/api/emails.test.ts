import { afterEach, expect, test, vi } from 'vitest';
import { countEmailVisit, readEmails, saveEmails, switchEmailOff, tellTimeZone } from '@/api/emails';

const CHOICES = { streakReminder: true, weeklySummary: false, beenAway: false };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function connect(answer: () => Response) {
  vi.stubGlobal('navigator', { locks: { request: async (_: string, work: () => unknown) => work() } });
  const sent: { method: string; path: string; body: string }[] = [];
  const fetched = vi.fn(async (request: Request) => {
    const { pathname, search } = new URL(request.url);
    sent.push({ method: request.method, path: pathname + search, body: await request.text() });
    return answer();
  });
  vi.stubGlobal('fetch', fetched);
  return sent;
}

const beIn = (timeZone: string) =>
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
    timeZone,
  } as Intl.ResolvedDateTimeFormatOptions);

test('only what changed is sent, with the time zone, and the answer says how things are', async () => {
  beIn('Europe/Vilnius');
  const sent = connect(() =>
    Response.json({ address: 'ona@example.com', ...CHOICES, timeZone: 'Europe/Vilnius' }),
  );
  expect(await saveEmails('ona', { streakReminder: true })).toEqual({
    address: 'ona@example.com',
    choices: CHOICES,
  });
  expect(sent).toEqual([
    {
      method: 'PATCH',
      path: '/api/account/emails?learner=ona',
      body: '{"streakReminder":true,"timeZone":"Europe/Vilnius"}',
    },
  ]);
});

test('reading them gives the address and the choices', async () => {
  connect(() => Response.json({ address: 'ona@example.com', ...CHOICES, timeZone: 'Europe/Vilnius' }));
  expect(await readEmails('ona')).toEqual({ address: 'ona@example.com', choices: CHOICES });
});

test.each([401, 409])('someone else is signed in now, or nobody: %i', async (status) => {
  connect(() => Response.json({}, { status }));
  expect(await readEmails('ona')).toBe('signed-out');
  expect(await saveEmails('ona', CHOICES)).toBe('signed-out');
});

test('the time zone is sent once for each place and learner, again when that failed, and after a while', async () => {
  let status = 503;
  const sent = connect(() => new Response(null, { status }));
  beIn('Europe/Vilnius');
  await tellTimeZone('ona');
  status = 204;
  await tellTimeZone('ona');
  await tellTimeZone('ona');
  expect(sent).toHaveLength(2);
  beIn('Asia/Tokyo');
  await tellTimeZone('ona');
  await tellTimeZone('jonas');
  expect(sent.slice(2).map(({ path, body }) => path + body)).toEqual([
    '/api/account/emails/time-zone?learner=ona{"timeZone":"Asia/Tokyo"}',
    '/api/account/emails/time-zone?learner=jonas{"timeZone":"Asia/Tokyo"}',
  ]);

  // Another device can have been used somewhere else meanwhile.
  const now = Date.now();
  vi.spyOn(Date, 'now').mockReturnValue(now + 4 * 60_000);
  await tellTimeZone('jonas');
  expect(sent).toHaveLength(4);
  vi.spyOn(Date, 'now').mockReturnValue(now + 6 * 60_000);
  await tellTimeZone('jonas');
  expect(sent).toHaveLength(5);
});

test('a link from an email is counted once, and the address is clean then', async () => {
  const sent = connect(() => new Response(null, { status: 204 }));
  window.history.replaceState(null, '', '/practise?email=WeeklySummary&link=button&a=b#c');
  countEmailVisit();
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({ method: 'POST', path: '/api/emails/opened/WeeklySummary/button' });
  expect(window.location.href).toMatch(/\/practise\?a=b#c$/);
  countEmailVisit();
  expect(sent).toHaveLength(1);
});

test('without a connection, the app opens as always', async () => {
  const failed = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
  vi.stubGlobal('fetch', failed);
  window.history.replaceState(null, '', '/?email=StreakEnds&link=button');
  countEmailVisit();
  await vi.waitFor(() => expect(failed).toHaveBeenCalled());
  expect(window.location.search).toBe('');
});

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
