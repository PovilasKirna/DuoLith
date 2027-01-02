import { useEffect, useId, useRef, useState } from 'react';
import { useCourse, useJudge } from '@/app/services';
import { LITHUANIAN_LETTERS } from '@/engine/text';
import type { ExerciseProps } from '@/types';
import { Input } from '@/ui/Input';
import { Tile } from '@/ui/Tile';
import { Frame, LessonStork, Prompt } from './Frame';
import { Reaction } from './Reaction';
import { Speakers } from './Speaker';
import { useSayOnce, useSpeech } from './speech';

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

  return (
    <Frame title={heard ? 'Type what you hear' : 'Type it in Lithuanian'}>
      {heard ? (
        <div className="flex flex-1 flex-wrap items-center justify-center gap-[14px]">
          <LessonStork
            verdict={verdict}
            className="w-[100px] min-[352px]:w-[150px] short:w-[112px] tiny:hidden keyboard:hidden"
          />
          <Speakers itemId={item.id} speech={speech} stacked />
        </div>
      ) : (
        <Prompt verdict={verdict} lang="en" text={item.en} />
      )}
      <div className="mt-auto flex flex-col gap-3.5 short:gap-2.5 tiny:gap-2 keyboard:gap-2 md:mx-auto md:w-full md:max-w-2xl">
        <label htmlFor={fieldId} className="text-base font-semibold keyboard:sr-only">
          Your answer
        </label>
        <Reaction kind={!verdict ? 'none' : verdict.ok ? 'right' : 'wrong'}>
          <Input
            size="lg"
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
            className={verdict?.ok ? 'border-meadow outline-meadow' : undefined}
          />
        </Reaction>
        <fieldset
          aria-label="Lithuanian letters"
          className="grid min-w-0 grid-cols-5 gap-x-[9px] gap-y-3 pb-2 tiny:gap-y-2.5 sm:grid-cols-9 keyboard:grid-cols-9 keyboard:gap-x-1 keyboard:pb-1"
        >
          {LITHUANIAN_LETTERS.map((letter) => (
            <Tile
              key={letter}
              lang="lt"
              disabled={!!verdict}
              // Keeps the field focused, so that a phone's keyboard doesn't close and open again.
              onPointerDown={(event) => event.preventDefault()}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => insert(letter)}
              className="h-12 min-h-0 justify-center px-0 font-semibold leading-none short:h-11 short:text-xl keyboard:h-11 keyboard:px-0 keyboard:text-lg"
            >
              {letter}
            </Tile>
          ))}
        </fieldset>
      </div>
    </Frame>
  );
}
