import { useState } from 'react';
import { useCourse, useSound } from '@/app/services';
import { cx } from '@/lib/cx';
import type { Drill, ExerciseProps } from '@/types';
import { drillNote, drillParts } from './drill';
import { Frame, Prompt } from './Frame';
import { GappedLine } from './GappedLine';
import { useNumberKeys } from './keys';
import { Option, optionState } from './Option';
import { Speakers, useCanHear } from './Speaker';
import { useSayOnce, useSpeech } from './speech';

export function Letter({ step, verdict, onReady }: ExerciseProps<'letter'>) {
  const drill = useCourse().item(step.itemId) as Drill;
  const sound = useSound();
  const speech = useSpeech();
  const canHear = useCanHear(drill.id);
  const [picked, setPicked] = useState<string | null>(null);
  const { answer } = drillParts(drill.lt);
  useSayOnce(speech, drill.id);

  const pick = (letter: string) => {
    sound.effect('tap');
    setPicked(letter);
    onReady(() => (letter === answer ? { ok: true } : { ok: false, note: drillNote(drill, letter) }));
  };
  useNumberKeys(step.options, pick, !verdict);

  return (
    <Frame title={canHear ? 'Which letter do you hear?' : 'Choose the letter'}>
      <div className="flex flex-1 flex-col justify-center gap-6 md:gap-8">
        {canHear ? (
          <Speakers itemId={drill.id} speech={speech} />
        ) : (
          <Prompt verdict={verdict} lang="en" text={drill.en} />
        )}
        <GappedLine drill={drill} picked={picked} verdict={verdict} className="text-[2.875rem] font-bold" />
        <div
          className={cx(
            'grid gap-x-3.5 gap-y-4.5 pb-1.5 md:mx-auto md:w-full md:max-w-3xl',
            step.options.length === 3 ? 'grid-cols-3' : 'grid-cols-2 md:grid-cols-4',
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
              className="h-[clamp(5rem,15.2dvh,8rem)] rounded-3xl text-[3.375rem] leading-none"
            >
              {letter}
            </Option>
          ))}
        </div>
      </div>
    </Frame>
  );
}
