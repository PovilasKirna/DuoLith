import { useState } from 'react';
import { useCourse, useSound } from '@/app/services';
import { markPicture } from '@/engine/judge';
import type { ExerciseProps, ItemId, Word } from '@/types';
import { Picture } from '@/ui/Picture';
import { Frame } from './Frame';
import { useNumberKeys } from './keys';
import { Option, optionState } from './Option';
import { useSpeech } from './speech';

export function PickPicture({ step, verdict, onReady }: ExerciseProps<'picture'>) {
  const course = useCourse();
  const sound = useSound();
  const { say } = useSpeech();
  const [picked, setPicked] = useState<ItemId | null>(null);

  const pick = (id: ItemId) => {
    if (id === picked) return;
    sound.effect('tap');
    say(id);
    setPicked(id);
    onReady({
      given: id,
      mark: () => markPicture(course.item(step.itemId) as Word, course.item(id) as Word),
    });
  };
  useNumberKeys(step.options, pick, !verdict);

  return (
    <Frame title={`Which one is “${course.item(step.itemId).en}”?`}>
      <div className="grid flex-1 grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] content-center gap-x-[14px] gap-y-5 short:gap-y-4 pb-1.5 md:mx-auto md:w-full md:max-w-[63.75rem] md:grid-cols-4 md:gap-5">
        {step.options.map((id, index) => (
          <Option
            key={id}
            index={index}
            state={optionState(id === picked, id === step.itemId, verdict)}
            picked={id === picked}
            disabled={!!verdict}
            onPick={() => pick(id)}
            badge="right-3.5 bottom-4"
            className="flex min-h-[clamp(7.5rem,24.4dvh,12.875rem)] flex-col items-center justify-center gap-3 tiny:gap-1.5 rounded-[22px] px-[6px] py-2 text-[1.1875rem] leading-tight md:gap-4 md:px-3.5 md:pt-6.5 md:pb-4.5 md:text-[1.3125rem]"
          >
            <Picture itemId={id} className="h-[clamp(4.25rem,14dvh,7.375rem)] w-auto max-w-full md:h-33" />
            <span
              lang="lt"
              className="max-w-full wrap-break-word md:min-h-8 md:content-center md:self-start md:pointer-fine:pr-10"
            >
              {course.item(id).lt}
            </span>
          </Option>
        ))}
      </div>
    </Frame>
  );
}
