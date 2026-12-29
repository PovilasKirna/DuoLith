import type { ComponentProps, ReactNode } from 'react';
import { useProgress } from '@/app/services';
import { MAX_HEARTS } from '@/engine/progress';
import { cx } from '@/lib/cx';
import { Bolt, Flame, Heart } from '@/ui/Icon';
import { count } from './count';
import { GoalDialog } from './GoalDialog';
import { HeartsDialog } from './HeartsDialog';
import { StreakDialog } from './StreakDialog';

/** Streak, XP today and hearts. Each opens a dialog. `long` spells out the streak where there's room. */
export function Stats({ long = false }: { long?: boolean }) {
  const { streak, xpToday, progress } = useProgress();
  const { hearts, dailyGoal } = progress;
  return (
    <>
      <StreakDialog
        trigger={
          <Stat icon={<Flame />} off={!xpToday} label={`Streak: ${count(streak, 'day')}`}>
            {long ? count(streak, 'day') : streak}
          </Stat>
        }
      />
      <GoalDialog
        trigger={
          <Stat icon={<Bolt />} off={!xpToday} label={`${xpToday} of ${dailyGoal} XP today`}>
            {xpToday}
          </Stat>
        }
      />
      <HeartsDialog
        trigger={
          <Stat icon={<Heart />} off={!hearts} label={`${hearts} of ${MAX_HEARTS} hearts`}>
            {hearts}
          </Stat>
        }
      />
    </>
  );
}

type StatProps = ComponentProps<'button'> & { icon: ReactNode; label: string; off: boolean };

function Stat({ icon, label, off, children, ...rest }: StatProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className="flex min-h-11 min-w-11 items-center justify-center gap-[5px] rounded-xl text-lg font-bold"
      {...rest}
    >
      <span className={cx(off && 'opacity-60 grayscale')}>{icon}</span>
      {children}
    </button>
  );
}
