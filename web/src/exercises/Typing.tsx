import { useEffect, useId, useRef, useState } from 'react';
import { useCourse, useJudge } from '@/app/services';
import { cx } from '@/lib/cx';
import type { ExerciseProps } from '@/types';
import { TapTick } from '@/ui/TapTick';
import { Frame, LessonStork, Prompt } from './Frame';
import { Reaction } from './Reaction';
import { Speakers } from './Speaker';
import { useSayOnce, useSpeech } from './speech';

const letters = [...'ąčęėįšųūž'];

export function Typing({ step, verdict, onReady }: ExerciseProps<'typing'>) {
  const item = useCourse().item(step.itemId);
  const judge = useJudge();
  const speech = useSpeech();
  const { heard } = step;
  const field = useRef<HTMLInputElement>(null);
  const fieldId = useId();
  const [text, setText] = useState('');
  useSayOnce(speech, heard ? item.id : null);

  // On a phone this would open the keyboard over the question.
  useEffect(() => {
    if (window.matchMedia?.('(hover: hover)').matches) field.current?.focus({ preventScroll: true });
  }, []);

  const change = (value: string) => {
    setText(value);
    onReady(value.trim() ? { given: value, mark: () => judge.lithuanian(value, item, { heard }) } : null);
  };
  const insert = (letter: string) => {
    const input = field.current;
    if (!input) return;
    input.setRangeText(letter, input.selectionStart ?? text.length, input.selectionEnd ?? text.length, 'end');
    input.focus({ preventScroll: true });
    change(input.value);
  };

  const border = !verdict ? 'border-baltic' : verdict.ok ? 'border-meadow' : 'border-brick';
  return (
    <Frame title={heard ? 'Type what you hear' : 'Type it in Lithuanian'}>
      {heard ? (
        <div className="flex flex-1 flex-wrap items-center justify-center gap-[14px]">
          <LessonStork
            verdict={verdict}
            className="w-[100px] min-[352px]:w-[150px] short:w-[112px] tiny:hidden"
          />
          <Speakers itemId={item.id} speech={speech} stacked />
        </div>
      ) : (
        <Prompt verdict={verdict} lang="en" text={item.en} />
      )}
      <div className="mt-auto flex flex-col gap-3.5 short:gap-2.5 tiny:gap-2 md:mx-auto md:w-full md:max-w-2xl">
        <label htmlFor={fieldId} className="text-base font-semibold">
          Your answer
        </label>
        <Reaction kind={!verdict ? 'none' : verdict.ok ? 'right' : 'wrong'}>
          <input
            ref={field}
            id={fieldId}
            lang="lt"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            value={text}
            readOnly={!!verdict}
            aria-invalid={verdict ? !verdict.ok : undefined}
            onChange={(event) => change(event.target.value)}
            className={cx(
              'h-16 short:h-14 tiny:h-12 w-full rounded-[18px] border-3 bg-soft px-[18px] text-[1.375rem] font-medium text-ink',
              border,
            )}
          />
        </Reaction>
        <fieldset
          aria-label="Lithuanian letters"
          className="grid min-w-0 grid-cols-5 gap-x-[9px] gap-y-3 pb-2 tiny:gap-y-2.5 sm:grid-cols-9"
        >
          {letters.map((letter) => (
            <button
              key={letter}
              type="button"
              lang="lt"
              disabled={!!verdict}
              // Keeps the field focused, so that a phone's keyboard doesn't close and open again.
              onPointerDown={(event) => event.preventDefault()}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => insert(letter)}
              className="key relative h-12 short:h-11 select-none rounded-[13px] border-2 border-line bg-panel text-[1.3125rem] font-semibold leading-none text-ink [--key-depth:4px] [--key-edge:var(--color-edge)]"
            >
              {letter}
              {!verdict && <TapTick />}
            </button>
          ))}
        </fieldset>
      </div>
    </Frame>
  );
}
