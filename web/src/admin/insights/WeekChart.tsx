import { useId, useState } from 'react';
import type { Week } from '@/api/admin';
import { useIsWide } from '@/layout/useMedia';
import { cn } from '@/lib/cn';
import { Button } from '@/ui/Button';
import { Card, CardHeader, CardTitle } from '@/ui/Card';

type Props = {
  title: string;
  weeks: Week[];
  /** Null when there's too little to say. */
  numberOf: (week: Week) => number | null;
  unit?: '%';
};

/** One column for each week. The first and the last have their number on top, and so has the one under the pointer. */
export function WeekChart({ title, weeks, numberOf, unit }: Props) {
  const [pointed, setPointed] = useState<number | null>(null);
  const [isTable, setTable] = useState(false);
  const id = useId();
  const other = isTable ? 'Chart' : 'Numbers';
  const values = weeks.map(numberOf);
  const top = unit ? 100 : roundTop(Math.max(...values.map((value) => value ?? 0)));
  const last = weeks.length - 1;
  // As many dates as fit next to each other.
  const step = useIsWide() ? 2 : 3;
  const inShort = (value: number | null) => (value === null ? 'Too few answers' : `${value}${unit ?? ''}`);
  return (
    <Card aria-labelledby={id} className="gap-5">
      <CardHeader className="items-baseline">
        <CardTitle id={id}>{title}</CardTitle>
        <Button variant="link" size="sm" aria-label={`${other}: ${title}`} onClick={() => setTable(!isTable)}>
          {other}
        </Button>
      </CardHeader>
      <div aria-hidden="true" className={cn('relative mt-3 mb-7 h-49 pl-10', isTable && 'hidden')}>
        {[top, top / 2, 0].map((line) => (
          <div
            key={line}
            className="absolute right-0 left-10 border-t border-line"
            style={{ bottom: `${(line / top) * 100}%` }}
          >
            <span className="absolute right-full -translate-y-1/2 pr-2.5 text-sm text-muted tabular-nums">
              {line}
            </span>
          </div>
        ))}
        <div
          className="relative flex h-full"
          onPointerLeave={({ pointerType }) => pointerType === 'mouse' && setPointed(null)}
        >
          {weeks.map(({ monday }, at) => {
            const value = values[at] ?? null;
            const isNamed = pointed === null ? at === 0 || at === last : at === pointed;
            const hasDate =
              pointed === null ? at === last || (at % step === 0 && at < last - 1) : at === pointed;
            return (
              <div
                key={monday}
                className="relative flex h-full flex-1 items-end justify-center"
                onPointerEnter={() => setPointed(at)}
                onPointerDown={() => setPointed(at)}
              >
                <div
                  className={cn(
                    'w-3/5 max-w-6 rounded-t bg-pick-line',
                    pointed !== null && !isNamed && 'opacity-50',
                  )}
                  style={{ height: `${((value ?? 0) / top) * 100}%` }}
                />
                {isNamed && (
                  <span
                    className="absolute bg-ground px-0.5 text-sm leading-none font-bold whitespace-nowrap"
                    style={{ bottom: `calc(${((value ?? 0) / top) * 100}% + 0.4rem)` }}
                  >
                    {value === null ? 'Too few' : inShort(value)}
                  </span>
                )}
                {hasDate && (
                  <span className="absolute top-full pt-2 text-sm leading-none whitespace-nowrap text-muted">
                    {shortDay(monday)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <table className={isTable ? 'w-full text-left tabular-nums' : 'sr-only'}>
        <thead>
          <tr>
            <th className="py-1 font-semibold">Week from</th>
            <th className="py-1 font-semibold">{unit ? 'Right' : 'Number'}</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map(({ monday }, at) => (
            <tr key={monday}>
              <th scope="row" className="py-1 font-normal">
                {shortDay(monday)}
              </th>
              <td>{inShort(values[at] ?? null)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** The next number that is easy to read, and so is its half: 4, 10, 20, 50, 100, 200 and so on. */
export function roundTop(most: number): number {
  for (let ten = 1; ; ten *= 10) {
    const top = [4, 10, 20].map((step) => step * ten).find((step) => step >= most);
    if (top) return top;
    if (50 * ten >= most) return 50 * ten;
  }
}

/** The server's day, wherever the browser is. */
const shortDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
