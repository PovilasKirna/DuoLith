import type { Item } from '@/types';

/** The Lithuanian without the brackets that mark a drill's answer. */
export const plainText = (item: Pick<Item, 'lt'>) => item.lt.replace(/[[\]]/g, '');

/** "ačiū" and "Aciu" both become "aciu", so a search works without a Lithuanian keyboard. */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .toLowerCase()
    .trim();
