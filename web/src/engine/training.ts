import type { Drill, Item, Pair, Table } from '@/types';

/** Lines that train a form instead of saying something new. They're planned and counted alike. */
export type Training = Drill | Table | Pair;

export const isTraining = (item: Item): item is Training =>
  item.kind === 'drill' || item.kind === 'table' || item.kind === 'pair';
