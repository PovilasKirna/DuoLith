import type { HardLine } from '@/api/admin';
import { EXERCISES } from '../words';

export const PERIODS = { recent: 'Last 8 weeks', week: 'This week', all: 'All time' };
export type Period = keyof typeof PERIODS;

/** Which hard lines are shown, as it stands in the address. */
export type InsightsSearch = { period?: Exclude<Period, 'recent'>; level?: number; exercise?: string };

export function readInsightsSearch({ period, level, exercise }: Record<string, unknown>): InsightsSearch {
  return {
    ...((period === 'week' || period === 'all') && { period }),
    ...(typeof level === 'number' && Number.isInteger(level) && { level }),
    ...(typeof exercise === 'string' && Object.hasOwn(EXERCISES, exercise) && { exercise }),
  };
}

export const findHardLines = (lines: HardLine[], { level, exercise }: InsightsSearch) =>
  lines.filter((line) => (!level || line.level === level) && (!exercise || line.exercise === exercise));
