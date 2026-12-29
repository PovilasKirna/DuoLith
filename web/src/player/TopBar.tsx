import { useState } from 'react';
import { Heart, Icon } from '@/ui/Icon';
import { ProgressBar } from '@/ui/ProgressBar';
import { LeaveDialog } from './LeaveDialog';

type Props = { progress: number; hearts: number | null; run: number; onQuit: () => void };

export function TopBar({ progress, hearts, run, onQuit }: Props) {
  const [leaving, setLeaving] = useState(false);
  return (
    <header className="relative mx-auto flex w-full max-w-[67.5rem] shrink-0 items-center gap-3.5 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-2 md:px-10 md:pt-9.5">
      <button
        type="button"
        aria-label="Quit lesson"
        onClick={() => setLeaving(true)}
        className="-mx-2 grid size-11 shrink-0 place-items-center rounded-xl text-muted"
      >
        <Icon name="x" size={26} weight={3} />
      </button>
      <div className="relative flex-1">
        {run > 0 && run % 5 === 0 && (
          <p className="absolute bottom-full left-0 pb-1.5 text-sm font-bold leading-none text-sun-ink">
            {run} in a row
          </p>
        )}
        <ProgressBar value={Math.round(100 * progress)} label="Lesson progress" />
      </div>
      {hearts !== null && (
        <p className="flex items-center gap-1.5 text-lg font-bold">
          <Heart />
          {hearts}
          <span className="sr-only">{hearts === 1 ? 'heart left' : 'hearts left'}</span>
        </p>
      )}
      <LeaveDialog open={leaving} onOpenChange={setLeaving} onLeave={onQuit} />
    </header>
  );
}
