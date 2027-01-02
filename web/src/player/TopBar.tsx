import { Button } from '@/ui/Button';
import { Heart, Icon } from '@/ui/Icon';
import { ProgressBar } from '@/ui/ProgressBar';
import { LeaveDialog } from './LeaveDialog';

type Props = {
  progress: number;
  hearts: number | null;
  run: number;
  /** Such as "2 of 12", in place of the hearts. */
  count?: string;
  onQuit: () => void;
};

export function TopBar({ progress, hearts, run, count, onQuit }: Props) {
  return (
    <header className="relative mx-auto flex w-full max-w-[67.5rem] shrink-0 items-center gap-[14px] px-[20px] pt-[max(20px,env(safe-area-inset-top))] short:pt-[max(14px,env(safe-area-inset-top))] pb-2 md:px-[40px] md:pt-[38px] keyboard:pt-[max(4px,env(safe-area-inset-top))] keyboard:pb-0">
      <LeaveDialog onLeave={onQuit}>
        <Button variant="ghost" size="icon" aria-label="Quit lesson" className="-mx-2">
          <Icon name="x" size={26} weight={3} />
        </Button>
      </LeaveDialog>
      <div className="relative flex-1">
        {run > 0 && run % 5 === 0 && (
          <p className="absolute bottom-full left-0 pb-1.5 text-sm font-bold leading-none text-sun-ink">
            {run} in a row
          </p>
        )}
        <ProgressBar value={Math.round(100 * progress)} label="Lesson progress" />
      </div>
      {count && <p className="text-base font-bold">{count}</p>}
      {hearts !== null && (
        <p className="flex items-center gap-1.5 text-lg font-bold">
          <Heart />
          {hearts}
          <span className="sr-only">{hearts === 1 ? 'heart left' : 'hearts left'}</span>
        </p>
      )}
    </header>
  );
}
