import { LayoutGroup, motion } from 'motion/react';
import { type MouseEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useSound } from '@/app/services';
import { cx } from '@/lib/cx';
import type { Verdict } from '@/types';
import { TapTick } from '@/ui/TapTick';
import { keyFor, useNumberKeys } from './keys';
import { Reaction } from './Reaction';

const tile =
  'flex items-center gap-2 rounded-[14px] border-2 px-[16px] text-left text-xl font-medium leading-tight max-w-full wrap-anywhere short:px-[14px] short:text-lg';
const face = 'key relative select-none bg-panel text-ink [--key-depth:4px]';
const edges = {
  none: 'border-line [--key-edge:var(--color-edge)]',
  right: 'border-meadow [--key-edge:var(--color-meadow)]',
  wrong: 'border-brick [--key-edge:var(--color-brick)]',
};

type Props = {
  tiles: string[];
  lang: 'lt' | 'en';
  verdict: Verdict | null;
  /** The words in the order they were put, and an empty list when the last one is taken out again. */
  onChange: (words: string[]) => void;
};

/** Word tiles that fly up to two ruled lines. A tap on a placed word sends it back. */
export function Tiles({ tiles, lang, verdict, onChange }: Props) {
  const sound = useSound();
  const group = useId();
  const bank = useRef<HTMLFieldSetElement>(null);
  const [placed, setPlaced] = useState<number[]>([]);
  const focusTile = useRef<number | null>(null);

  // A tile leaves its place when it's pressed. From the keyboard, focus moves on to the next one instead of getting lost.
  useEffect(() => {
    if (focusTile.current === null) return;
    bank.current
      ?.querySelector<HTMLElement>(`[data-tile="${focusTile.current}"]`)
      ?.focus({ preventScroll: true });
    focusTile.current = null;
  });

  const change = (next: number[]) => {
    sound.effect('tap');
    setPlaced(next);
    onChange(next.flatMap((index) => tiles[index] ?? []));
  };
  const put = (index: number, event?: MouseEvent) => {
    const next = [...placed, index];
    const free = [...tiles.keys()].filter((i) => !next.includes(i));
    if (event?.detail === 0) focusTile.current = free.find((i) => i > index) ?? free[0] ?? null;
    change(next);
  };
  const takeOut = (index: number, event?: MouseEvent) => {
    if (event?.detail === 0) focusTile.current = index;
    change(placed.filter((i) => i !== index));
  };
  useNumberKeys([...tiles.keys()], (i) => (placed.includes(i) ? takeOut(i) : put(i)), !verdict);

  const outcome = !verdict ? 'none' : verdict.ok ? 'right' : 'wrong';
  return (
    <LayoutGroup id={group}>
      <div className="flex flex-col gap-5 short:gap-2 md:mx-auto md:w-full md:max-w-2xl">
        <Reaction kind={outcome}>
          <fieldset
            aria-label="Your answer"
            className="flex min-h-[calc(2*var(--row)+2px)] min-w-0 flex-wrap content-start gap-x-2 gap-y-2.5 bg-[repeating-linear-gradient(transparent_0_calc(var(--row)-2px),var(--line)_calc(var(--row)-2px)_var(--row))] pt-1.5 [--row:3.75rem] short:gap-y-1.5 short:pt-1 short:[--row:3.375rem] tiny:[--row:3.125rem]"
          >
            {placed.map((index) => (
              <Flying key={index} index={index}>
                <button
                  type="button"
                  lang={lang}
                  disabled={!!verdict}
                  onClick={(event) => takeOut(index, event)}
                  className={cx(tile, face, edges[outcome], 'mb-1 min-h-11.5 short:min-h-11 tiny:min-h-10')}
                >
                  {tiles[index]}
                  {!verdict && <TapTick />}
                </button>
              </Flying>
            ))}
          </fieldset>
        </Reaction>
        <fieldset
          ref={bank}
          aria-label="Words to use"
          className="flex min-w-0 flex-wrap justify-center gap-x-2.5 gap-y-3.5 pt-3.5 pb-2 short:gap-x-2 short:gap-y-2.5 short:pt-2 tiny:gap-y-2 tiny:pt-1 tiny:pb-1.5"
        >
          {tiles.map((word, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a word can come twice, and the tiles never move
            <div key={index} className="grid max-w-full rounded-[14px] bg-used">
              {placed.includes(index) ? (
                <span aria-hidden="true" className={cx(tile, 'invisible min-h-12.5 short:min-h-11')}>
                  <TileFace word={word} index={index} />
                </span>
              ) : (
                <Flying index={index}>
                  <button
                    type="button"
                    lang={lang}
                    data-tile={index}
                    disabled={!!verdict}
                    onClick={(event) => put(index, event)}
                    className={cx(tile, face, edges.none, 'min-h-12.5 short:min-h-11')}
                  >
                    <TileFace word={word} index={index} />
                    {!verdict && <TapTick />}
                  </button>
                </Flying>
              )}
            </div>
          ))}
        </fieldset>
      </div>
    </LayoutGroup>
  );
}

/** Moves its tile between the bank and the line. Around the button, whose own press effect also uses transforms. */
function Flying({ index, children }: { index: number; children: ReactNode }) {
  return (
    <motion.div
      layoutId={String(index)}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="grid max-w-full"
    >
      {children}
    </motion.div>
  );
}

function TileFace({ word, index }: { word: string; index: number }) {
  return (
    <>
      {word}
      <span
        aria-hidden="true"
        className="hidden text-sm font-semibold text-muted empty:hidden md:pointer-fine:inline"
      >
        {keyFor(index)}
      </span>
    </>
  );
}
