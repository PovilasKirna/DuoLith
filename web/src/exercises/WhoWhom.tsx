import { useState } from 'react';
import { useCourse, useSound } from '@/app/services';
import { markPair } from '@/engine/judge';
import type { ExerciseProps, Pair } from '@/types';
import { Scene } from '@/ui/Scene';
import { Frame, Prompt } from './Frame';
import { useNumberKeys } from './keys';
import { Option, optionState } from './Option';
import { Speaker, SpeakerHint, useCanHear } from './Speaker';
import { useSayOnce, useSpeech } from './speech';

export function WhoWhom({ step, verdict, onReady }: ExerciseProps<'pair'>) {
  const pair = useCourse().item(step.itemId) as Pair;
  const sound = useSound();
  const speech = useSpeech();
  const canHear = useCanHear(step.itemId);
  const [picked, setPicked] = useState<string | null>(null);
  useSayOnce(speech, step.itemId);

  const pick = (option: string) => {
    sound.effect('tap');
    setPicked(option);
    onReady({ given: option, mark: () => markPair(pair, option) });
  };
  useNumberKeys(step.options, pick, !verdict);

  return (
    <Frame title={pair.question}>
      <Prompt
        verdict={verdict}
        lang="lt"
        text={pair.lt}
        speaker={canHear && <Speaker itemId={step.itemId} speech={speech} />}
        hint={<SpeakerHint speech={speech} />}
      />
      <div className="mt-auto grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-4 pb-3.5 short:gap-3 short:pb-2 tiny:gap-2.5 md:mx-auto md:w-full md:max-w-3xl">
        {step.options.map((option, index) => {
          const [who, whom] = option === pair.en ? [pair.who, pair.whom] : [pair.whom, pair.who];
          return (
            <Option
              key={option}
              index={index}
              state={optionState(option === picked, option === pair.en, verdict)}
              picked={option === picked}
              disabled={!!verdict}
              onPick={() => pick(option)}
              className="flex flex-col items-center gap-2 px-3.5 pt-3 pb-3.5 text-lg leading-tight font-semibold tiny:gap-1 tiny:py-2 md:py-5"
            >
              <Scene who={who} whom={whom} />
              <span className="wrap-break-word md:pointer-fine:px-8">{option}</span>
            </Option>
          );
        })}
      </div>
    </Frame>
  );
}
