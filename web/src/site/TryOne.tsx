import { useState } from 'react';
import { useCourse, useSound } from '@/app/services';
import { markDrill, splitDrill } from '@/engine/judge';
import { GappedLine } from '@/exercises/GappedLine';
import { Option, optionState } from '@/exercises/Option';
import { Speaker } from '@/exercises/Speaker';
import { useSpeech } from '@/exercises/speech';
import type { Drill, ItemId } from '@/types';
import { House, Moon, OnNest } from './Sky';

/** A question from the course, as in a lesson. The answer isn't kept. */
export function TryOne({ itemId }: { itemId: ItemId }) {
  const drill = useCourse().item(itemId) as Drill;
  const sound = useSound();
  const speech = useSpeech();
  const [picked, setPicked] = useState<string | null>(null);
  const { answer } = splitDrill(drill);
  const verdict = picked === null ? null : markDrill(drill, picked);

  const pick = (ending: string) => {
    setPicked(ending);
    sound.effect(ending === answer ? 'right' : 'wrong');
  };

  return (
    <section aria-label="Try one" className="relative max-w-[480px] min-w-0 flex-[1_1_300px]">
      <Moon className="-top-6 right-9 w-20 md:-top-16 md:right-36 md:w-28 xl:-top-26 xl:right-33 xl:w-40" />
      {/* With very large letters, the bubble goes above the stork. */}
      <div className="relative flex flex-wrap-reverse items-start">
        <House mound className="absolute right-7 bottom-0 -z-10 w-29 xl:hidden" />
        <OnNest mood={!verdict ? 'idle' : verdict.ok ? 'happy' : 'sad'} />
        <p
          aria-live="polite"
          className="relative mb-19 -ml-3.5 min-w-0 flex-[1_1_8rem] rounded-2xl bg-panel px-4 py-3 leading-snug font-medium wrap-anywhere"
        >
          {verdict ? (
            <>
              <b className="block">{verdict.ok ? 'Yes!' : 'Not quite.'}</b> {drill.tip}
            </>
          ) : (
            'Which ending does sugar need here?'
          )}
        </p>
      </div>
      <div className="relative flex flex-col gap-5 rounded-4xl bg-panel px-5 pt-6 pb-7">
        <div className="flex items-center gap-3.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold">Try one: choose the ending</h2>
            <p className="mt-1 text-muted">{drill.en}</p>
          </div>
          {verdict && <Speaker itemId={itemId} speech={speech} />}
        </div>
        <GappedLine
          drill={drill}
          picked={verdict ? answer : null}
          verdict={verdict && { ok: true }}
          className="text-3xl font-semibold"
        />
        <noscript>
          <p className="text-center text-muted">Switch on JavaScript in this browser to answer.</p>
        </noscript>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.25rem),1fr))] gap-3">
          {drill.options.map(({ text }, index) => (
            <Option
              key={text}
              index={index}
              lang="lt"
              state={optionState(text === picked, text === answer, verdict)}
              picked={text === picked}
              disabled={false}
              spent={!!verdict}
              onPick={() => verdict || pick(text)}
              badge={null}
              mark="-top-3 -right-2"
              className="min-h-18 px-1 text-2xl wrap-break-word"
            >
              {text}
            </Option>
          ))}
        </div>
      </div>
    </section>
  );
}
