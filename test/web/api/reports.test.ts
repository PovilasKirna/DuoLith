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
  await reportsOn(7)(report);
  const [request] = fetch.mock.calls[0] as [Request];
  expect(new URL(request.url).pathname).toBe('/api/reports');
  const { itemId, ...rest } = report;
  expect(await request.json()).toEqual({ ...rest, lineId: itemId, courseVersion: 7 });
});

test.each([400, 429, 503])('a %i is an error, so that they can try again', async (status) => {
  vi.stubGlobal('fetch', async () => new Response(null, { status }));
  await expect(reportsOn(7)(report)).rejects.toThrow(`Sending a report: ${status}`);
});
