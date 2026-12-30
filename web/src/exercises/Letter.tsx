import { useState } from 'react';
import { useCourse, useSound } from '@/app/services';
import { markDrill, splitDrill } from '@/engine/judge';
import { cx } from '@/lib/cx';
import type { Drill, ExerciseProps } from '@/types';
import { Frame } from './Frame';
import { GappedLine } from './GappedLine';
import { useNumberKeys } from './keys';
import { Option, optionState } from './Option';
import { Speakers } from './Speaker';
import { useSayOnce, useSpeech } from './speech';

export function Letter({ step, verdict, onReady }: ExerciseProps<'letter'>) {
  const drill = useCourse().item(step.itemId) as Drill;
  const sound = useSound();
  const speech = useSpeech();
  const [picked, setPicked] = useState<string | null>(null);
  const { answer } = splitDrill(drill);
  useSayOnce(speech, drill.id);

  const pick = (letter: string) => {
    sound.effect('tap');
    setPicked(letter);
    onReady({ given: letter, mark: () => markDrill(drill, letter) });
  };
  useNumberKeys(step.options, pick, !verdict);

  return (
    <Frame title="Which letter do you hear?">
      <div className="flex flex-1 flex-col justify-center gap-6 short:gap-4 md:gap-8">
        <Speakers itemId={drill.id} speech={speech} />
        <GappedLine drill={drill} picked={picked} verdict={verdict} className="text-[2.875rem] font-bold" />
        <div
          className={cx(
            'grid gap-2.5 pb-1.5 sm:gap-[14px] md:mx-auto md:w-full md:max-w-3xl',
            step.options.length === 3 ? 'grid-cols-3' : 'grid-cols-4',
          )}
        >
          {step.options.map((letter, index) => (
            <Option
              key={letter}
              index={index}
              lang="lt"
              state={optionState(letter === picked, letter === answer, verdict)}
              picked={letter === picked}
              disabled={!!verdict}
              onPick={() => pick(letter)}
              className="h-[clamp(5rem,15.2dvh,8rem)] rounded-3xl text-[2.75rem] leading-none sm:text-[3.375rem]"
            >
              {letter}
            </Option>
          ))}
        </div>
      </div>
    </Frame>
  );
}
