import { useEffect, useState } from 'react';
import { type LineInList, PanelClosed, type PreviewInList, previewLines } from '@/api/admin';
import { useAdmin } from '../useAdmin';

/** Longer than for one line, because the server has more to do. */
const PAUSE_MS = 700;

/** Two lines with the same key are the same line, wherever they are in the text. */
export const keyOf = (line: LineInList) => JSON.stringify([line.lesson, line.isPractice, line.line]);

type Seen = { key: string; found: Map<string, PreviewInList> | null };

/**
 * What the grammar rules and the dictionary make of the list on the screen.
 * @param words Goes up when the dictionary has learned a word, so that it's asked again.
 */
export function useListPreview(topicId: string, lines: LineInList[], words: number) {
  const { close } = useAdmin();
  const [seen, setSeen] = useState<Seen | null>(null);
  const key = lines.length ? `${words} ${JSON.stringify(lines)}` : null;

  useEffect(() => {
    if (!key) return;
    let isGone = false;
    const timer = setTimeout(async () => {
      const asked: LineInList[] = JSON.parse(key.slice(key.indexOf(' ') + 1));
      try {
        const answers = await previewLines(topicId, asked);
        // A line that's in the list twice is only new the first time. That one counts for both.
        const pairs = asked.map((line, at) => [keyOf(line), answers[at]] as const).reverse();
        if (!isGone) setSeen({ key, found: new Map(pairs.flatMap(([id, one]) => (one ? [[id, one]] : []))) });
      } catch (error) {
        if (isGone) return;
        if (error instanceof PanelClosed) close(error.why);
        else setSeen({ key, found: null });
      }
    }, PAUSE_MS);
    return () => {
      isGone = true;
      clearTimeout(timer);
    };
  }, [key, topicId, close]);

  return {
    /** Lines that didn't change keep what was found for them, until the next answer. */
    find: (line: LineInList) => seen?.found?.get(keyOf(line)),
    isFailed: !!key && seen?.key === key && !seen.found,
  };
}
