import { useState } from 'react';
import { useCourse, useSound } from '@/app/services';
import { markDrill, splitDrill } from '@/engine/judge';
import { cx } from '@/lib/cx';
import type { Drill, ExerciseProps } from '@/types';
import { Frame, Prompt } from './Frame';
import { GappedLine } from './GappedLine';
import { useNumberKeys } from './keys';
import { Option, optionState } from './Option';

function titleFor(drill: Drill): string {
  const { stem, after } = splitDrill(drill);
  if (drill.options.every((option) => !option.name)) return 'Choose the letter';
  if (/^\p{L}/u.test(after)) return 'Choose the beginning';
  return stem ? 'Choose the ending' : 'Choose the word';
}

/** As many columns as fit, so that a long ending or large text gets a wider tile. */
function columns(options: string[]): string {
  const longest = Math.max(...options.map((option) => option.length));
  if (options.length <= 3 && longest <= 4)
    return 'grid-cols-[repeat(auto-fit,minmax(min(100%,5.25rem),1fr))]';
  if (options.length === 4 && longest <= 8) return 'grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))]';
  return 'grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))]';
}

export function Ending({ step, verdict, onReady }: ExerciseProps<'ending'>) {
  const drill = useCourse().item(step.itemId) as Drill;
  const sound = useSound();
  const [picked, setPicked] = useState<string | null>(null);
  const { answer } = splitDrill(drill);
  const short = step.options.every((option) => option.length <= 4);

  const pick = (ending: string) => {
    sound.effect('tap');
    setPicked(ending);
    onReady({ given: ending, mark: () => markDrill(drill, ending) });
  };
  useNumberKeys(step.options, pick, !verdict);

  return (
    <Frame title={titleFor(drill)}>
      <Prompt verdict={verdict} lang="en" text={drill.en} />
      <GappedLine
        drill={drill}
        picked={picked}
        verdict={verdict}
        className="text-[2rem] font-semibold short:text-[1.75rem] tiny:text-[1.375rem]"
      />
      <div
        className={cx(
          'mt-auto grid gap-x-3 gap-y-4 pb-6.5 short:gap-y-3 short:pb-2 tiny:gap-y-2.5 md:mx-auto md:w-full md:max-w-3xl',
          columns(step.options),
        )}
      >
        {step.options.map((ending, index) => (
          <Option
            key={ending}
            index={index}
            lang="lt"
            state={optionState(ending === picked, ending === answer, verdict)}
            picked={ending === picked}
            disabled={!!verdict}
            onPick={() => pick(ending)}
            badge="top-1/2 right-3 -translate-y-1/2"
            className={cx(
              'px-1 leading-tight wrap-break-word',
              short
                ? 'min-h-21 text-[1.75rem] short:min-h-16 tiny:min-h-13'
                : 'min-h-16 text-[1.375rem] short:min-h-14 tiny:min-h-12 tiny:text-xl',
            )}
          >
            {ending}
          </Option>
        ))}
      </div>
    </Frame>
  );
}
