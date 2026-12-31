import type { Report } from '@/app/services';
import { api, timeout } from './client';

/** @param courseVersion The version on the screen. Someone can have put the mistake right since. */
export const reportsOn =
  (courseVersion: number) =>
  async ({ itemId, ...report }: Report) => {
    const { response } = await api.POST('/api/reports', {
      body: { ...report, lineId: itemId, courseVersion },
      signal: timeout(),
    });
    if (response.status === 429) return false;
    if (!response.ok) throw new Error(`Sending a report: ${response.status}`);
    return true;
  };
