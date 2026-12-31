import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { type HardLine, PanelClosed, readHardLines } from '@/api/admin';
import { useIsWide } from '@/layout/useMedia';
import { Button } from '@/ui/Button';
import { Problem } from '@/ui/Problem';
import { Select } from '@/ui/Select';
import { Toggle } from '@/ui/Toggle';
import { useAdmin } from '../useAdmin';
import { EXERCISES } from '../words';
import { findHardLines, type InsightsSearch, PERIODS, type Period } from './insightsSearch';

const FEW = 10;
const WEEKS: Record<Period, number | undefined> = { recent: 8, week: 0, all: undefined };

type Props = { search: InsightsSearch; change: (changed: Record<string, unknown>) => void };

/** The lines that go wrong most often at the first try. */
export function HardestLines({ search, change }: Props) {
  const { close } = useAdmin();
  const period = search.period ?? 'recent';
  const [loaded, setLoaded] = useState<{ period: Period; lines: HardLine[] | 'failed' } | null>(null);
  const [isAll, setAll] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies(attempt): it asks again
  useEffect(() => {
    let isLatest = true;
    readHardLines(WEEKS[period]).then(
      (lines) => isLatest && setLoaded({ period, lines }),
      (error) => {
        if (error instanceof PanelClosed) close(error.why);
        else if (isLatest) setLoaded({ period, lines: 'failed' });
      },
    );
    return () => {
      isLatest = false;
    };
  }, [period, close, attempt]);

  const isReading = loaded?.period !== period;
  const all = loaded && loaded.lines !== 'failed' ? loaded.lines : [];
  const found = findHardLines(all, search);
  const shown = isAll ? found : found.slice(0, FEW);
  const levels = [...new Set([...all.map(({ level }) => level), ...(search.level ? [search.level] : [])])];
  return (
    <section aria-labelledby="hardest" className="flex flex-col gap-3.5">
      <h2 id="hardest" className="text-xl font-bold">
        Hardest lines
      </h2>
      <div className="flex flex-wrap items-center gap-3">
        <fieldset className="flex flex-wrap gap-2 max-lg:w-full lg:flex-1">
          <legend className="sr-only">Which weeks</legend>
          {(Object.keys(PERIODS) as Period[]).map((one) => (
            <Toggle key={one} pressed={period === one} onClick={() => change({ period: one })}>
              {PERIODS[one]}
            </Toggle>
          ))}
        </fieldset>
        <Select
          aria-label="Level"
          className="max-lg:flex-1 lg:w-42"
          value={search.level ?? ''}
          onChange={({ target }) => change({ level: Number(target.value) || undefined })}
        >
          <option value="">All levels</option>
          {levels.sort().map((level) => (
            <option key={level} value={level}>
              Level {level}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Exercise"
          className="max-lg:flex-1 lg:w-48"
          value={search.exercise ?? ''}
          onChange={({ target }) => change({ exercise: target.value || undefined })}
        >
          <option value="">All exercises</option>
          {Object.entries(EXERCISES).map(([exercise, name]) => (
            <option key={exercise} value={exercise}>
              {name}
            </option>
          ))}
        </Select>
      </div>
      {loaded?.lines === 'failed' && !isReading ? (
        <>
          <Problem>That didn’t load. Try again.</Problem>
          <Button variant="secondary" size="fit" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </Button>
        </>
      ) : (
        <>
          {shown.length > 0 && <Lines lines={shown} isOld={isReading} />}
          {!isReading && !shown.length && (
            <p role="status">
              {all.length
                ? 'No line fits that.'
                : 'Too few answers yet. A line comes here after ten first tries.'}
            </p>
          )}
          {shown.length < found.length && (
            <Button variant="link" size="sm" className="self-start" onClick={() => setAll(true)}>
              Show all {found.length}
            </Button>
          )}
        </>
      )}
      <p className="text-sm text-muted">
        Only answers to the text that learners have now. A hard line isn’t always a bad one: some endings are
        hard.
      </p>
    </section>
  );
}

function Lines({ lines, isOld }: { lines: HardLine[]; isOld: boolean }) {
  const wide = useIsWide();
  return (
    <table aria-busy={isOld} className="w-full border-collapse text-left aria-busy:opacity-50">
      <thead className="border-b-2 border-line text-sm text-muted max-lg:sr-only">
        <tr>
          <th className="w-[30%] py-2 pr-4 font-semibold">Line</th>
          {wide && <th className="py-2 pr-4 font-semibold">Exercise</th>}
          <th className="py-2 pr-4 font-semibold">First try right</th>
          {wide && <th className="py-2 pr-4 font-semibold">Most common mistake</th>}
          {wide && <th className="py-2 font-semibold">First tries</th>}
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={`${line.id} ${line.exercise}`} className="border-b-2 border-line last:border-0">
            <th scope="row" className="py-3.5 pr-4 leading-snug font-normal wrap-anywhere">
              <Link
                to="/admin/course/line/$lineId"
                params={{ lineId: line.id }}
                lang="lt"
                className="block font-semibold text-pick-text"
              >
                {line.lt}
              </Link>
              <span className="block text-sm text-muted">{line.en}</span>
              {!wide && (
                <span className="block pt-1 text-sm">
                  {EXERCISES[line.exercise] ?? line.exercise}, {line.firstTries} first tries
                </span>
              )}
              {!wide && line.mistake && (
                <span className="block text-sm">
                  Often: <span lang={languageOf(line)}>{line.mistake}</span>
                </span>
              )}
            </th>
            {wide && <td className="py-3.5 pr-4">{EXERCISES[line.exercise] ?? line.exercise}</td>}
            <td className="py-3.5 pr-4 max-lg:w-24 max-lg:pr-0 max-lg:align-top">
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5 tabular-nums">
                <span className="w-10">{line.percentRight}%</span>
                <span aria-hidden="true" className="block h-2 w-17 overflow-hidden rounded-full bg-line">
                  <span className="block h-full bg-pick-line" style={{ width: `${line.percentRight}%` }} />
                </span>
              </span>
            </td>
            {wide && (
              <td lang={languageOf(line)} className="py-3.5 pr-4 wrap-anywhere">
                {line.mistake}
              </td>
            )}
            {wide && <td className="py-3.5 tabular-nums">{line.firstTries}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Of the mistake. Only one kind of exercise is answered in English. */
const languageOf = ({ exercise }: HardLine) => (exercise === 'meaning' ? undefined : 'lt');
