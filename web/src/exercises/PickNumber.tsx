import { useState } from 'react';
import { useCourse, useSound } from '@/app/services';
import { markNumber } from '@/engine/judge';
import { cn } from '@/lib/cn';
import type { ExerciseProps, SaidNumber } from '@/types';
import { isTime, Shown } from './Clock';
import { Frame, Prompt } from './Frame';
import { useNumberKeys } from './keys';
import { Option, optionState } from './Option';
import { Speakers } from './Speaker';
import { useSayOnce, useSpeech } from './speech';

/** A price, a time or a number, said out loud. Someone who can't listen now reads it instead. */
export function PickNumber({ step, verdict, onReady }: ExerciseProps<'number'>) {
  const number = useCourse().item(step.itemId) as SaidNumber;
  const sound = useSound();
  const speech = useSpeech();
  const [picked, setPicked] = useState<string | null>(null);
  useSayOnce(speech, step.heard ? number.id : null);

  const pick = (option: string) => {
    sound.effect('tap');
    setPicked(option);
    onReady({ given: option, mark: () => markNumber(number, option) });
  };
  useNumberKeys(step.options, pick, !verdict);

  return (
    <Frame title={number.question}>
      {step.heard ? (
        <div className="flex flex-1 items-center justify-center">
          <Speakers itemId={number.id} speech={speech} />
        </div>
      ) : (
        <Prompt verdict={verdict} lang="lt" text={number.lt} />
      )}
      <div className="mt-auto grid grid-cols-2 gap-x-3.5 gap-y-4 pb-3.5 short:gap-y-3 short:pb-2 md:mx-auto md:w-full md:max-w-3xl md:grid-cols-4">
        {step.options.map((option, index) => (
          <Option
            key={option}
            index={index}
            state={optionState(option === picked, option === number.shows, verdict)}
            picked={option === picked}
            disabled={!!verdict}
            onPick={() => pick(option)}
            className={cn(
              'grid place-items-center px-2 text-3xl font-bold whitespace-nowrap tiny:text-2xl',
              isTime(number.shows)
                ? 'h-35 short:h-27 tiny:h-22 md:h-44'
                : 'h-26 short:h-20 tiny:h-16 md:h-32',
            )}
          >
            <Shown shows={option} className="size-28 short:size-21 tiny:size-17" />
          </Option>
        ))}
      </div>
    </Frame>
  );
}
