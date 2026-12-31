import { afterEach, expect, test, vi } from 'vitest';
import { reportsOn } from '@/api/reports';
import type { Report } from '@/app/services';

const report: Report = {
  id: '0b9a2f1e-5a57-4a39-9d6b-0f3a0f7f2c11',
  itemId: 'w-kate',
  exercise: 'picture',
  problem: 'Sound',
  answerId: null,
};

afterEach(() => vi.unstubAllGlobals());

test('a report says which version of the course was on the screen', async () => {
  const fetch = vi.fn(async (_: Request) => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  expect(await reportsOn(7)(report)).toBe(true);
  const [request] = fetch.mock.calls[0] as [Request];
  expect(new URL(request.url).pathname).toBe('/api/reports');
  const { itemId, ...rest } = report;
  expect(await request.json()).toEqual({ ...rest, lineId: itemId, courseVersion: 7 });
});

test('too many from one address is not an error of the connection', async () => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 429 }));
  expect(await reportsOn(7)(report)).toBe(false);
});

test.each([400, 503])('a %i is an error, so that they can try again', async (status) => {
  vi.stubGlobal('fetch', async () => new Response(null, { status }));
  await expect(reportsOn(7)(report)).rejects.toThrow(`Sending a report: ${status}`);
});
