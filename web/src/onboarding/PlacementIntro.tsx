import { levelColour } from '@/layout/levelColour';
import { cn } from '@/lib/cn';
import { Button } from '@/ui/Button';
import { Screen, Spotlight } from '@/ui/Screen';
import { StepHeader } from './StepHeader';

const levels = [1, 2, 3, 4, 5, 6, 7];

type Props = { onBack: () => void; onTest: () => void; onBeginning: () => void };

export function PlacementIntro({ onBack, onTest, onBeginning }: Props) {
  return (
    <Screen
      header={<StepHeader progress={90} onBack={onBack} />}
      footer={
        <>
          <Button variant="secondary" onClick={onBeginning}>
            Begin at level 1
          </Button>
          <Button onClick={onTest}>Start the test</Button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-5.5 px-2 text-center">
        <Spotlight label="The stork" />
        <h1 tabIndex={-1} className="font-extrabold text-3xl leading-[1.15] outline-none">
          Let’s find your level
        </h1>
        <p className="text-lg text-muted leading-[1.45]">
          A short test that gets harder as you go. After two mistakes at a level it stops, and you start
          there.
        </p>
        <div role="img" aria-label="Seven levels" className="flex w-full justify-center gap-1.5 pt-1">
          {levels.map((level) => (
            <span
              key={level}
              className={cn(
                'grid h-11 min-w-0 max-w-[38px] flex-1 place-items-center rounded-xl bg-(--level) font-bold text-base text-white',
                levelColour(level),
              )}
            >
              {level}
            </span>
          ))}
        </div>
      </div>
    </Screen>
  );
}
