import { cx } from '@/lib/cx';
import { Button } from '@/ui/Button';
import { Screen, Spotlight } from '@/ui/Screen';
import { StepHeader } from './StepHeader';

const levelColours = [
  'bg-level-1',
  'bg-level-2',
  'bg-level-3',
  'bg-level-4',
  'bg-level-5',
  'bg-level-6',
  'bg-level-7',
];

type Props = { onBack: () => void; onTest: () => void; onBeginning: () => void };

export function PlacementIntro({ onBack, onTest, onBeginning }: Props) {
  return (
    <Screen
      header={<StepHeader progress={90} onBack={onBack} />}
      footer={
        <>
          <Button onClick={onTest}>Start the test</Button>
          <Button tone="plain" onClick={onBeginning}>
            Begin at level 1
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-5.5 px-2 text-center">
        <Spotlight label="The stork" />
        <h1 tabIndex={-1} className="font-extrabold text-[2.125rem] leading-[1.15] outline-none">
          Let’s find your level
        </h1>
        <p className="text-lg text-muted leading-[1.45]">
          A short test that gets harder as you go. After two mistakes at a level it stops, and you start
          there.
        </p>
        <div role="img" aria-label="Seven levels" className="flex w-full justify-center gap-1.5 pt-1">
          {levelColours.map((colour, i) => (
            <span
              key={colour}
              className={cx(
                'grid h-11 min-w-0 max-w-[38px] flex-1 place-items-center rounded-xl font-bold text-[17px] text-white',
                colour,
              )}
            >
              {i + 1}
            </span>
          ))}
        </div>
      </div>
    </Screen>
  );
}
