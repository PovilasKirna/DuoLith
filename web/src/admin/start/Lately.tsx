import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { type HistoryEntry, PanelClosed, readHistory } from '@/api/admin';
import { Button } from '@/ui/Button';
import { Card, CardHeader, CardTitle } from '@/ui/Card';
import { inWords } from '../historyWords';
import { useAdmin } from '../useAdmin';
import { whenWas } from '../words';

const FEW = 3;

/** The last things that someone did. */
export function Lately() {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const { close } = useAdmin();
  useEffect(() => {
    readHistory({}).then(
      (page) => setEntries(page.entries.slice(0, FEW)),
      (error) => {
        // Without them, the rest of the page is still of use.
        if (error instanceof PanelClosed) close(error.why);
      },
    );
  }, [close]);
  if (!entries.length) return null;
  return (
    <Card>
      <CardHeader className="items-baseline">
        <CardTitle>Lately</CardTitle>
        <Button asChild variant="link" size="sm">
          <Link to="/admin/history" aria-label="All of the history">
            All
          </Link>
        </Button>
      </CardHeader>
      <ul className="flex flex-col gap-3.5">
        {entries.map((entry) => {
          const { by, what } = inWords(entry);
          return (
            <li key={`${entry.at} ${entry.kind} ${entry.about}`} className="leading-snug wrap-anywhere">
              {what}
              {entry.about && entry.lineId && (
                <>
                  : <span lang="lt">{entry.about}</span>
                </>
              )}
              <span className="block text-sm text-muted">
                {by}, {whenWas(entry.at)}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
