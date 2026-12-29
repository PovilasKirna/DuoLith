import { LayoutGroup, motion } from 'motion/react';
import { type MouseEvent, useEffect, useId, useRef, useState } from 'react';
import { useSound } from '@/app/services';
import { cx } from '@/lib/cx';
import type { Verdict } from '@/types';
import { keyFor, useNumberKeys } from './keys';
import { Reaction } from './Reaction';

const tile =
  'flex items-center gap-2 rounded-[14px] border-2 px-[16px] text-left text-xl font-medium leading-tight max-w-full wrap-anywhere';
const face = 'key select-none border-line bg-panel text-ink [--key-depth:4px] [--key-edge:var(--color-edge)]';
const flight = { duration: 0.2, ease: 'easeOut' } as const;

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

  const edge = !verdict ? '' : verdict.ok ? 'border-meadow!' : 'border-brick!';
  return (
    <LayoutGroup id={group}>
      <div className="flex flex-col gap-5 md:mx-auto md:w-full md:max-w-2xl">
        <Reaction kind={!verdict ? 'none' : verdict.ok ? 'right' : 'wrong'}>
          <fieldset
            aria-label="Your answer"
            className="flex min-h-30.5 min-w-0 flex-wrap content-start gap-x-2 gap-y-2.5 bg-[repeating-linear-gradient(transparent_0_3.625rem,var(--line)_3.625rem_3.75rem)] pt-1.5"
          >
            {placed.map((index) => (
              <motion.button
                key={index}
                type="button"
                layoutId={String(index)}
                transition={flight}
                lang={lang}
                disabled={!!verdict}
                onClick={(event) => takeOut(index, event)}
                className={cx(tile, face, 'mb-1 min-h-11.5', edge)}
              >
                {tiles[index]}
              </motion.button>
            ))}
          </fieldset>
        </Reaction>
        <fieldset
          ref={bank}
          aria-label="Words to use"
          className="flex min-w-0 flex-wrap justify-center gap-x-2.5 gap-y-3.5 pt-3.5 pb-2"
        >
          {tiles.map((word, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a word can come twice, and the tiles never move
            <div key={index} className="grid max-w-full rounded-[14px] bg-used">
              {placed.includes(index) ? (
                <span aria-hidden="true" className={cx(tile, 'invisible min-h-12.5')}>
                  <TileFace word={word} index={index} />
                </span>
              ) : (
                <motion.button
                  type="button"
                  layoutId={String(index)}
                  transition={flight}
                  lang={lang}
                  data-tile={index}
                  disabled={!!verdict}
                  onClick={(event) => put(index, event)}
                  className={cx(tile, face, 'min-h-12.5')}
                >
                  <TileFace word={word} index={index} />
                </motion.button>
              )}
            </div>
          ))}
        </fieldset>
      </div>
    </LayoutGroup>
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
