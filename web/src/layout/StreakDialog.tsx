import type { ReactElement } from 'react';
import { useProgress } from '@/app/services';
import { dayOf } from '@/engine/progress';
import { cx } from '@/lib/cx';
import { Button } from '@/ui/Button';
import { Flame, Icon } from '@/ui/Icon';
import { Dialog, DialogClose, DialogTitle } from './Dialog';

export function StreakDialog({ trigger }: { trigger: ReactElement }) {
  const { streak, xpToday } = useProgress();
  const advice = xpToday
    ? 'You’ve practised today. One lesson a day keeps it going.'
    : streak
      ? 'Do one lesson today to keep it going.'
      : 'Do a lesson today to start one.';
  return (
    <Dialog
      trigger={trigger}
      title={
        <>
          <div aria-hidden="true" className="relative">
            <Flame size={150} />
            <b className="absolute inset-x-0 top-[84px] text-[44px] leading-none font-extrabold text-on-amber">
              {streak}
            </b>
          </div>
          <DialogTitle>
            <span className="sr-only">{streak}</span> day streak
          </DialogTitle>
        </>
      }
    >
      <p className="text-lg leading-snug text-muted">{advice}</p>
      <Week />
      <DialogClose>
        <Button>OK</Button>
      </DialogClose>
    </Dialog>
  );
}

const weekday = (time: number, style: 'narrow' | 'long') =>
  new Intl.DateTimeFormat('en-GB', { weekday: style }).format(time);

/** Today and the six days before it, oldest first. */
function lastSevenDays() {
  const today = new Date().setHours(12, 0, 0, 0);
  return [6, 5, 4, 3, 2, 1, 0].map((back) => {
    const day = new Date(today).setDate(new Date(today).getDate() - back);
    return {
      key: dayOf(day),
      initial: weekday(day, 'narrow'),
      name: back === 0 ? 'Today' : weekday(day, 'long'),
    };
  });
}

function Week() {
  const { xpByDay } = useProgress().progress;
  return (
    <ul
      aria-label="The last seven days"
      className="grid w-full grid-cols-7 gap-1 rounded-[22px] border-2 border-line px-2.5 py-[18px]"
    >
      {lastSevenDays().map(({ key, initial, name }) => {
        const done = !!xpByDay[key];
        return (
          <li
            key={key}
            className={cx(
              'flex flex-col items-center gap-2 text-[0.9375rem] font-semibold',
              !done && 'text-muted',
            )}
          >
            <span aria-hidden="true">{initial}</span>
            <span className="sr-only">
              {name}: {done ? 'practised' : 'no practice'}
            </span>
            <span
              className={cx(
                'grid aspect-square w-full max-w-[38px] place-items-center rounded-full',
                done ? 'bg-amber text-on-amber' : 'bg-used',
              )}
            >
              {done && <Icon name="check" size={22} weight={3.4} />}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
