import { useCallback, useEffect, useRef, useState } from 'react';
import { type HistoryPage, PanelClosed, readHistory } from '@/api/admin';
import type { HistorySearch } from './historySearch';
import { useAdmin } from './useAdmin';

/** Long enough for the next letter, so that not every one of them asks the server. */
const TYPING = 300;

/** The history a page at a time. Another search begins again, and shows the old rows until the new ones are there. */
export function useHistory({ part, words }: HistorySearch) {
  const { close } = useAdmin();
  const [page, setPage] = useState<HistoryPage | null>(null);
  /** What didn't load: the page after this one, or the first. */
  const [failed, setFailed] = useState<{ after: HistoryPage | null } | null>(null);
  const [isReading, setReading] = useState(true);
  const latest = useRef(0);

  const read = useCallback(
    async (after: HistoryPage | null) => {
      const turn = ++latest.current;
      setReading(true);
      setFailed(null);
      try {
        const next = await readHistory({ part, words }, after?.before ?? undefined);
        if (turn !== latest.current) return;
        setPage(after ? { ...next, entries: [...after.entries, ...next.entries] } : next);
      } catch (error) {
        if (turn !== latest.current) return;
        if (error instanceof PanelClosed) close(error.why);
        else setFailed({ after });
      }
      setReading(false);
    },
    [part, words, close],
  );

  const isFirst = useRef(true);
  useEffect(() => {
    const wait = isFirst.current ? 0 : TYPING;
    isFirst.current = false;
    const timer = setTimeout(() => void read(null), wait);
    return () => {
      clearTimeout(timer);
      // An answer to the search before this one is too late now.
      latest.current++;
    };
  }, [read]);

  return {
    page,
    isFailed: !!failed,
    isReading,
    again: () => void read(failed?.after ?? null),
    more: () => void read(page),
  };
}
