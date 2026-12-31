import type { Drill, DrillForm, Item, Pair, SaidNumber, Table } from '@/types';

/** Lines that train a form or the numbers instead of saying something new. They're planned and counted alike. */
export type Training = Drill | Table | Pair | SaidNumber;

const KINDS: Record<Training['kind'], true> = { drill: true, table: true, pair: true, number: true };

export const isTraining = (item: Item): item is Training => item.kind in KINDS;

/** The case or the time that it trains. Letters and numbers have none. */
export const formOf = (item: Training): DrillForm | null => (item.kind === 'number' ? null : item.form);
