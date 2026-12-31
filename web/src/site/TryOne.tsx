import { useState } from 'react';
import { useCourse, useSound } from '@/app/services';
import { markDrill, splitDrill } from '@/engine/judge';
import { GappedLine } from '@/exercises/GappedLine';
import { Option, optionState } from '@/exercises/Option';
import { Speaker } from '@/exercises/Speaker';
import { useSpeech } from '@/exercises/speech';
import type { Drill, ItemId } from '@/types';
import { Stork } from '@/ui/Stork';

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
    <section aria-label="Try one" className="max-w-[480px] min-w-0 flex-[1_1_300px]">
      {/* With very large letters, the bubble goes above the stork. */}
      <div className="flex flex-wrap-reverse items-start">
        <OnNest mood={!verdict ? 'idle' : verdict.ok ? 'happy' : 'sad'} />
        <p
          aria-live="polite"
          className="mb-14 -ml-3.5 min-w-0 flex-[1_1_8rem] rounded-2xl bg-panel px-4 py-3 leading-snug font-medium wrap-anywhere sm:mb-18"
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

/** The nest stands on the card below it. */
function OnNest({ mood }: { mood: 'idle' | 'happy' | 'sad' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="60 60 264 300"
      className="relative -mb-3 -ml-1.5 w-[clamp(120px,45vw,190px)] flex-none overflow-visible"
    >
      <g transform="translate(84 76)">
        <Stork size={218} shadow={false} mood={mood} />
      </g>
      <path d="M116 310c8 34 152 34 160 0z" fill="#8A5F3C" />
      <path
        d="M108 306l60 20M284 306l-64 22M126 322l80-8M270 320l-90-8"
        fill="none"
        stroke="#5E3D27"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
  );
}
