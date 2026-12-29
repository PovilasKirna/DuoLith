import type { ReactElement } from 'react';
import { useProgress } from '@/app/services';
import { cx } from '@/lib/cx';
import { Button } from '@/ui/Button';
import { Flame, Icon } from '@/ui/Icon';
import { Dialog, DialogClose, DialogTitle } from './Dialog';
import { lastSevenDays } from './days';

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
            <span className="sr-only">{streak} </span>day streak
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
