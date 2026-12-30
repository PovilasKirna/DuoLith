import type { ReactElement } from 'react';
import { useProgress } from '@/app/services';
import { dayOf } from '@/engine/progress';
import { cn } from '@/lib/cn';
import { Button, Buttons } from '@/ui/Button';
import { Card } from '@/ui/Card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/ui/Dialog';
import { Flame, Icon } from '@/ui/Icon';

export function StreakDialog({ trigger }: { trigger: ReactElement }) {
  const { streak, xpToday } = useProgress();
  const advice = xpToday
    ? 'You’ve practised today. One lesson a day keeps it going.'
    : streak
      ? 'Do one lesson today to keep it going.'
      : 'Do a lesson today to start one.';
  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <div aria-hidden="true" className="relative">
          <Flame size={150} />
          <b className="absolute inset-x-0 top-[84px] text-[44px] leading-none font-extrabold text-on-amber">
            {streak}
          </b>
        </div>
        <DialogTitle>
          <span className="sr-only">{streak}</span> day streak
        </DialogTitle>
        <DialogDescription>{advice}</DialogDescription>
        <Week />
        <Buttons>
          <DialogClose asChild>
            <Button>OK</Button>
          </DialogClose>
        </Buttons>
      </DialogContent>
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
    <Card asChild className="grid w-full grid-cols-7 gap-1 px-2.5 py-4.5">
      <ul aria-label="The last seven days">
        {lastSevenDays().map(({ key, initial, name }) => {
          const done = !!xpByDay[key];
          return (
            <li
              key={key}
              className={cn('flex flex-col items-center gap-2 text-sm font-semibold', !done && 'text-muted')}
            >
              <span aria-hidden="true">{initial}</span>
              <span className="sr-only">
                {name}: {done ? 'practised' : 'no practice'}
              </span>
              <span
                className={cn(
                  'grid aspect-square w-full max-w-[38px] place-items-center rounded-full',
                  done ? 'bg-flame text-white' : 'bg-used',
                )}
              >
                {done && <Icon name="check" size={22} weight={3.4} />}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
