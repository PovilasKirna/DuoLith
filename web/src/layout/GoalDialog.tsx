import type { ReactElement } from 'react';
import { useProgress } from '@/app/services';
import { Button, Buttons } from '@/ui/Button';
import { Choice } from '@/ui/Choice';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/ui/Dialog';
import { ProgressBar } from '@/ui/ProgressBar';

const goals = [
  { name: 'Easy', xp: 10 },
  { name: 'Regular', xp: 20 },
  { name: 'Serious', xp: 30 },
  { name: 'Intense', xp: 50 },
];

/** Undefined for a goal from before there was this choice. */
export const goalName = (dailyGoal: number) => goals.find(({ xp }) => xp === dailyGoal)?.name;

export function GoalDialog({ trigger }: { trigger: ReactElement }) {
  const { progress, setDailyGoal } = useProgress();
  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Daily goal</DialogTitle>
        <GoalProgress />
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset can't be a flex column in every browser */}
        <div role="group" aria-label="XP each day" className="flex w-full flex-col gap-3.5 pb-2">
          {goals.map(({ name, xp }) => (
            <Choice
              key={xp}
              state={progress.dailyGoal === xp ? 'picked' : 'open'}
              onClick={() => setDailyGoal(xp)}
              size="row"
            >
              {name} <span className="text-base font-medium">{xp} XP</span>
            </Choice>
          ))}
        </div>
        <Buttons>
          <DialogClose asChild>
            <Button>Done</Button>
          </DialogClose>
        </Buttons>
      </DialogContent>
    </Dialog>
  );
}

export function GoalProgress() {
  const { progress, xpToday } = useProgress();
  const goal = progress.dailyGoal;
  return (
    <div className="flex w-full items-center gap-3">
      <ProgressBar
        value={Math.min(xpToday, goal)}
        max={goal}
        label="Today’s goal"
        className="min-w-12 flex-1"
      />
      <b>
        {xpToday} of {goal} XP
      </b>
    </div>
  );
}
