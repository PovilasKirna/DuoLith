import { fold } from '@/engine/text';
import type { Guide } from './guides';

/* Which guides the page with all of them shows. */

const PER_PAGE = 6;

/** The newest one has a place of its own on the first page. */
export const pageCount = (all: Guide[]) => Math.max(1, Math.ceil((all.length - 1) / PER_PAGE));

export const pathOf = (page: number) => (page === 1 ? '/guides' : `/guides/page/${page}`);

export function guidesOn(page: number, all: Guide[]) {
  // Those of the same day stay in their order.
  const [newest, ...rest] = [...all].sort((a, b) => b.added.localeCompare(a.added));
  return {
    newest: page === 1 ? newest : undefined,
    others: rest.slice((page - 1) * PER_PAGE, page * PER_PAGE),
  };
}

const wordsIn = (text: string) => fold(text).split(' ').filter(Boolean);

/**
 * The guides that have a word beginning with each word that was typed. Nobody has to type ą or č.
 * Null when there's nothing to look for.
 */
export function findGuides(typed: string, all: Guide[]) {
  const asked = wordsIn(typed);
  if (!asked.length) return null;
  return all.filter(({ name, summary, topic, cover, alsoFoundBy }) => {
    const words = wordsIn([name, summary, topic, ...cover, alsoFoundBy].join(' '));
    return asked.every((start) => words.some((word) => word.startsWith(start)));
  });
}
