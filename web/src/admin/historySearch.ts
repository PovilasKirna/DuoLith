import type { HistoryPart } from '@/api/admin';

export const PARTS: Record<HistoryPart, string> = {
  course: 'Course',
  releases: 'Releases',
  people: 'People',
};

/** What the history shows, as it stands in the address. */
export type HistorySearch = { part?: HistoryPart; words?: string };

export function readHistorySearch({ part, words }: Record<string, unknown>): HistorySearch {
  return {
    ...(typeof part === 'string' && Object.hasOwn(PARTS, part) && { part: part as HistoryPart }),
    // An address with "words=7" gives a number.
    ...((typeof words === 'string' || typeof words === 'number') && words !== '' && { words: `${words}` }),
  };
}
