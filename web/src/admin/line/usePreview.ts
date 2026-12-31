import { useEffect, useState } from 'react';
import { type LinePreview, type LineToEdit, PanelClosed, previewLine, type WrittenLine } from '@/api/admin';
import { useAdmin } from '../useAdmin';
import { isFilledIn, isSame } from './written';

/** Long enough that it doesn't ask after every letter. */
const PAUSE_MS = 400;

type Seen = { key: string; preview: LinePreview | null };

type Saved = Pick<LineToEdit, 'id' | 'written' | 'finished' | 'problems'>;

/**
 * What the grammar rules and the dictionary make of the text on the screen.
 * @param words Goes up when the dictionary has learned a word, so that it's asked again.
 */
export function usePreview(line: Saved, written: WrittenLine, words: number) {
  const { close } = useAdmin();
  const [seen, setSeen] = useState<Seen | null>(null);
  const needsAnswer = isFilledIn(written) && !isSame(written, line.written);
  const key = needsAnswer ? `${words} ${JSON.stringify(written)}` : null;

  useEffect(() => {
    if (!key) return;
    let isGone = false;
    const timer = setTimeout(async () => {
      try {
        const preview = await previewLine(line.id, JSON.parse(key.slice(key.indexOf(' ') + 1)));
        if (!isGone) setSeen({ key, preview });
      } catch (error) {
        if (isGone) return;
        if (error instanceof PanelClosed) close(error.why);
        else setSeen({ key, preview: null });
      }
    }, PAUSE_MS);
    return () => {
      isGone = true;
      clearTimeout(timer);
    };
  }, [key, line.id, close]);

  if (!key || !seen)
    return { finished: line.finished, problems: line.problems, isFailed: false, isOld: !!key };
  // Until the answer for the newest text is there, the one before it stays.
  return {
    finished: seen.preview?.finished ?? null,
    problems: seen.preview?.problems ?? [],
    isFailed: !seen.preview,
    /** Whether it's still the answer for the text from before. */
    isOld: seen.key !== key,
  };
}
