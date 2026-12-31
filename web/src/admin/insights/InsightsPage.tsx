import { useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { PanelClosed, readWeeks, type Week } from '@/api/admin';
import { useTitle } from '@/layout/useTitle';
import { ErrorPage } from '@/pages/ErrorPage';
import { LoadingPage } from '@/pages/LoadingPage';
import { Card } from '@/ui/Card';
import { AdminHeader } from '../AdminFrame';
import { useAdmin } from '../useAdmin';
import { HardestLines } from './HardestLines';
import { readInsightsSearch } from './insightsSearch';
import { WeekChart } from './WeekChart';

/** What learners do and where they get stuck. */
export function InsightsPage() {
  const search = readInsightsSearch(useSearch({ strict: false }));
  const navigate = useNavigate();
  const { close } = useAdmin();
  const [weeks, setWeeks] = useState<Week[] | 'failed' | null>(null);
  useTitle('Insights');
  const load = useCallback(() => {
    readWeeks().then(setWeeks, (error) => {
      if (error instanceof PanelClosed) close(error.why);
      else setWeeks('failed');
    });
  }, [close]);
  useEffect(load, [load]);
  if (!weeks) return <LoadingPage as="div" />;
  if (weeks === 'failed') return <ErrorPage as="div" onRetry={load} />;

  // This week isn't over, so next to the others it would always look bad.
  const full = weeks.slice(0, -1);
  const since = full.slice(full.findIndex(({ learners }) => learners > 0));
  const isNew = !full.some(({ learners }) => learners > 0);
  const shown = isNew ? weeks.at(-1) : full.at(-1);
  return (
    <div className="flex flex-1 flex-col gap-6 px-5 pt-4 pb-10 lg:px-8 lg:pt-7.5">
      <AdminHeader title="Insights" detail="What learners do and where they get stuck. Never who." />
      {shown && <InNumbers week={shown} isRunning={isNew} />}
      {!isNew && since.length > 1 ? (
        <div className="flex flex-col gap-6 lg:flex-row">
          <div className="min-w-0 flex-1">
            <WeekChart title="Learners each week" weeks={since} numberOf={({ learners }) => learners} />
          </div>
          <div className="min-w-0 flex-1">
            <WeekChart
              title="First tries right each week, in %"
              weeks={since}
              numberOf={({ percentRight }) => percentRight}
              unit="%"
            />
          </div>
        </div>
      ) : (
        <p>There are too few weeks yet to see how it changes.</p>
      )}
      <HardestLines
        search={search}
        change={(changed) =>
          void navigate({
            to: '/admin/insights',
            search: readInsightsSearch({ ...search, ...changed }),
            replace: true,
          })
        }
      />
    </div>
  );
}

function InNumbers({ week, isRunning }: { week: Week; isRunning: boolean }) {
  const numbers = [
    [week.learners, isRunning ? 'learners this week so far' : 'learners last week'],
    [week.newLearners, 'of them new'],
    [week.backFromLastWeek, 'came back from the week before'],
    [week.lessonsFinished, 'lessons finished'],
  ] as const;
  return (
    <Card>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
        {numbers.map(([number, what]) => (
          <li key={what} className="leading-snug text-muted">
            <b className="block text-3xl leading-tight font-extrabold text-ink">{number}</b> {what}
          </li>
        ))}
      </ul>
    </Card>
  );
}
