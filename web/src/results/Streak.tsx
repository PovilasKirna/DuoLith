import { cn } from '@/lib/cn';
import { Card } from '@/ui/Card';
import { MainButton, Screen } from '@/ui/Screen';

export type StreakDay = { date: string; practised: boolean };

/** The seven days up to `today`, oldest first. Dates are local days, such as "2026-12-29". */
export function lastSevenDays(xpByDay: Record<string, number>, today: string): StreakDay[] {
  return [6, 5, 4, 3, 2, 1, 0].map((ago) => {
    const day = new Date(`${today}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() - ago);
    const date = day.toISOString().slice(0, 10);
    return { date, practised: (xpByDay[date] ?? 0) > 0 };
  });
}

type Props = { streak: number; days: StreakDay[]; onContinue: () => void };

export function Streak({ streak, days, onContinue }: Props) {
  const count = streak.toLocaleString('en-GB');
  return (
    <Screen
      className="bg-sun/65"
      footer={
        <MainButton variant="secondary" aria-describedby="streak-title" onClick={onContinue}>
          Continue
        </MainButton>
      }
    >
      <div className="flex flex-col items-center gap-4.5 text-center">
        <BigFlame count={count} />
        <h1 id="streak-title" tabIndex={-1} className="outline-none font-extrabold text-4xl leading-[1.1]">
          <span className="sr-only">{count} </span>day streak
        </h1>
        <p className="text-lg text-muted leading-[1.45]">One lesson a day keeps it going.</p>
        <Card asChild className="mt-2 grid w-full grid-cols-7 gap-1 bg-panel px-2.5 py-4.5">
          <ol aria-label="The last seven days">
            {days.map((day) => (
              <Day key={day.date} {...day} />
            ))}
          </ol>
        </Card>
      </div>
    </Screen>
  );
}

const FLAME = 'var(--color-flame)';

function Day({ date, practised }: StreakDay) {
  const weekday = (length: 'long' | 'narrow') =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: length, timeZone: 'UTC' });
  return (
    <li
      className={cn(
        'flex flex-col items-center gap-2 font-semibold text-sm',
        practised ? 'text-ink' : 'text-muted',
      )}
    >
      <span aria-hidden="true">{weekday('narrow')}</span>
      <span className="sr-only">
        {weekday('long')}: {practised ? 'practised' : 'no practice'}
      </span>
      <svg aria-hidden="true" viewBox="0 0 38 38" className="w-full max-w-[38px]">
        <circle cx="19" cy="19" r="19" fill={practised ? FLAME : 'var(--color-line)'} />
        {practised && (
          <path
            d="M11.7 19.9l4.6 4.6L26.4 13.5"
            fill="none"
            stroke="#fff"
            strokeWidth="3.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </li>
  );
}

/** Font sizes that keep one, two, three and more characters inside the flame. */
const COUNT_SIZES = [7.4, 6, 4.4];

function BigFlame({ count }: { count: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="w-[clamp(130px,100dvh-540px,300px)] max-w-full">
      <path
        d="M12.5 1.5c1 4.5 7.5 7 7.5 13a8 8 0 0 1-16 0c0-3 1.5-5 3-6.5.3 1.6 1 2.5 2 3 .2-4 1.5-7 3.5-9.5z"
        fill={FLAME}
      />
      <path d="M12 8.5c.6 2.4 5 4 5 7.6a5 5 0 0 1-10 0c0-3 3.5-4.6 5-7.6z" fill="var(--color-amber)" />
      <text
        x="12"
        y="15.6"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={COUNT_SIZES[count.length - 1] ?? 3.2}
        fontWeight="800"
        fill="var(--color-on-amber)"
      >
        {count}
      </text>
    </svg>
  );
}
