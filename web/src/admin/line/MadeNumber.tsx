import type { LinePreview } from '@/api/admin';
import { Shown } from '@/exercises/Clock';
import { cn } from '@/lib/cn';
import { Card, CardTitle } from '@/ui/Card';
import { NothingMade } from './NothingMade';

type Props = {
  /** Null while something is wrong with it. */
  number: Extract<LinePreview['finished'], { kind: 'number' }> | null;
};

/** The four answers that learners choose from. */
export function MadeNumber({ number }: Props) {
  if (!number) return <NothingMade />;
  return (
    <Card>
      <CardTitle>{number.question}</CardTitle>
      <ul className="grid grid-cols-2 gap-3">
        {[number.shows, ...number.decoys].map((shows, i) => (
          <li
            key={shows}
            className={cn(
              'grid justify-items-center gap-1.5 rounded-2xl border-2 p-3.5 text-2xl font-bold',
              i ? 'border-line' : 'border-meadow text-right-ink',
            )}
          >
            <Shown shows={shows} className="size-21" />
            <span className="text-sm font-medium">{i ? 'Wrong' : 'Right'}</span>
          </li>
        ))}
      </ul>
      {number.tip && <p className="leading-snug">{number.tip}</p>}
    </Card>
  );
}
