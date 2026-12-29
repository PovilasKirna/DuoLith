import { useState } from 'react';
import { useCourse, useSound } from '@/app/services';
import type { ExerciseProps, ItemId } from '@/types';
import { plain } from './drill';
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
  const [picked, setPicked] = useState<ItemId | null>(null);
  useSayOnce(speech, step.itemId);

  const pick = (id: ItemId) => {
    sound.effect('tap');
    setPicked(id);
    onReady(() => ({ ok: id === step.itemId }));
  };
  useNumberKeys(step.options, pick, !verdict);

  return (
    <Frame title="What does it mean?">
      <Prompt
        verdict={verdict}
        lang="lt"
        text={plain(course.item(step.itemId).lt)}
        speaker={canHear && <Speaker itemId={step.itemId} speech={speech} />}
        hint={<SpeakerHint speech={speech} />}
      />
      <div className="mt-auto flex flex-col gap-4 pb-3.5 md:mx-auto md:w-full md:max-w-2xl">
        {step.options.map((id, index) => (
          <Option
            key={id}
            index={index}
            state={optionState(id === picked, id === step.itemId, verdict)}
            picked={id === picked}
            disabled={!!verdict}
            onPick={() => pick(id)}
            badge="top-1/2 right-4 -translate-y-1/2"
            className="min-h-18 px-4.5 py-2.5 pr-8 text-left text-[1.1875rem] font-medium leading-snug md:pointer-fine:pr-16"
          >
            {course.item(id).en}
          </Option>
        ))}
      </div>
    </Frame>
  );
}
