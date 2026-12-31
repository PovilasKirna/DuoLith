import { readHardLines } from '@/api/admin';
import { Card, CardTitle } from '@/ui/Card';
import { PercentRight } from '../insights/PercentRight';
import { useInsight } from '../insights/useInsight';
import { EXERCISES, languageOf } from '../words';

/** How learners do with the text that is live, for those who may see it. */
export function LineTries({ id }: { id: string }) {
  const tries = useInsight(readHardLines);
  if (!tries) return null;
  const exercises = tries.filter((one) => one.id === id);
  return (
    <Card>
      <CardTitle>First tries right</CardTitle>
      {exercises.length ? (
        <ul className="flex flex-col gap-3">
          {exercises.map(({ exercise, percentRight, firstTries, mistake }) => (
            <li key={exercise} className="leading-snug">
              <span className="flex items-center justify-between gap-3">
                <b className="font-semibold">{EXERCISES[exercise] ?? exercise}</b>
                <PercentRight percent={percentRight} />
              </span>
              <span className="block text-sm text-muted">{firstTries} first tries</span>
              {mistake && (
                <span className="block text-sm wrap-anywhere">
                  Often: <span lang={languageOf(exercise)}>{mistake}</span>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>Too few answers yet.</p>
      )}
      <p className="text-sm text-muted">
        Only answers to the text that is live. An exercise is here after ten first tries.
      </p>
    </Card>
  );
}
