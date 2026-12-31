import { useEffect, useEffectEvent, useState } from 'react';
import { type LineInList, PanelClosed, type PreviewInList, previewLines } from '@/api/admin';
import { useAdmin } from '../useAdmin';

/** Longer than for one line, because the server has more to do. */
const PAUSE_MS = 700;

/** Two lines with the same key are the same line, wherever they are in the text. */
const keyOf = (line: LineInList) => JSON.stringify([line.lesson, line.isPractice, line.line]);

/** For each line, what was found every time that it's in the list. Only the first time can it be new. */
type Found = Map<string, PreviewInList[]>;
type Seen = { key: string; found: Found | null };

/**
 * What the grammar rules and the dictionary make of the list on the screen.
 * @param words Goes up when the dictionary has learned a word, so that it's asked again.
 * @param onGone The topic has fewer lessons by now than the list needs.
 */
export function useListPreview(
  topicId: string,
  lines: LineInList[],
  words: number,
  onGone: () => Promise<void>,
) {
  const { close } = useAdmin();
  const [seen, setSeen] = useState<Seen | null>(null);
  const key = lines.length ? `${words} ${JSON.stringify(lines)}` : null;

  const tellGone = useEffectEvent(onGone);

  useEffect(() => {
    if (!key) return;
    let isGone = false;
    const timer = setTimeout(async () => {
      const asked: LineInList[] = JSON.parse(key.slice(key.indexOf(' ') + 1));
      try {
        const answers = await previewLines(topicId, asked);
        if (!answers) {
          if (isGone) return;
          setSeen({ key, found: null });
          return tellGone();
        }
        const found: Found = new Map();
        for (const [at, answer] of answers.entries()) {
          const line = asked[at];
          if (line) found.set(keyOf(line), [...(found.get(keyOf(line)) ?? []), answer]);
        }
        if (!isGone) setSeen({ key, found });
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

  const times = new Map<string, number>();
  return {
    /** In the order of the lines. Those that didn't change keep what was found for them, until the next answer. */
    found: lines.map((line) => {
      const time = times.get(keyOf(line)) ?? 0;
      times.set(keyOf(line), time + 1);
      return seen?.found?.get(keyOf(line))?.[time];
    }),
    isFailed: !!key && seen?.key === key && !seen.found,
  };
}
