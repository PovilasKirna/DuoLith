import { useState } from 'react';
import { useCourse, useSound } from '@/app/services';
import { markMeaning } from '@/engine/judge';
import type { ExerciseProps, ItemId, Word } from '@/types';
import { Frame, Prompt } from './Frame';
import { useNumberKeys } from './keys';
import { Option, optionState } from './Option';
import { Speaker, SpeakerHint, useCanHear } from './Speaker';
import { useSayOnce, useSpeech } from './speech';

export function PickMeaning({ step, verdict, onReady }: ExerciseProps<'word'>) {
  const course = useCourse();
  const sound = useSound();
  const speech = useSpeech();
  const canHear = useCanHear(step.itemId);
  const word = course.item(step.itemId) as Word;
  const [picked, setPicked] = useState<ItemId | null>(null);
  useSayOnce(speech, step.itemId);

  const pick = (id: ItemId) => {
    sound.effect('tap');
    setPicked(id);
    onReady({ given: id, mark: () => markMeaning(word, course.item(id) as Word) });
  };
  useNumberKeys(step.options, pick, !verdict);

  return (
    <Frame title="What does it mean?">
      <Prompt
        verdict={verdict}
        lang="lt"
        text={word.lt}
        speaker={canHear && <Speaker itemId={step.itemId} speech={speech} />}
        hint={<SpeakerHint speech={speech} />}
      />
      <div className="mt-auto flex flex-col gap-4 pb-3.5 short:gap-3 short:pb-2 tiny:gap-2.5 md:mx-auto md:w-full md:max-w-2xl">
        {step.options.map((id, index) => (
          <Option
            key={id}
            index={index}
            state={optionState(id === picked, id === step.itemId, verdict)}
            picked={id === picked}
            disabled={!!verdict}
            onPick={() => pick(id)}
            badge="top-1/2 right-4 -translate-y-1/2"
            mark="top-1/2 right-2.5 -translate-y-1/2 md:right-4"
            className="min-h-18 short:min-h-15 tiny:min-h-12 px-[18px] py-2.5 tiny:py-1.5 pr-[44px] text-left text-lg font-medium leading-snug md:pointer-fine:pr-16"
          >
            {course.item(id).en}
          </Option>
        ))}
      </div>
    </Frame>
  );
}
