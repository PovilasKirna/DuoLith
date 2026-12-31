import { LayoutGroup } from 'motion/react';
import { type MouseEvent, useId, useRef, useState } from 'react';
import { useSound } from '@/app/services';
import type { Verdict } from '@/types';
import { Tile, type TileState } from '@/ui/Tile';
import { useNumberKeys } from './keys';
import { Reaction } from './Reaction';
import { Flying, nextFree, TileBank } from './TileBank';

type Props = {
  tiles: string[];
  lang: 'lt' | 'en';
  verdict: Verdict | null;
  /** For the parts of one word: how many there are. Each has a place of its own, instead of the two lines. */
  slots?: number;
  /** The words in the order they were put, and an empty list when the last one is taken out again. */
  onChange: (words: string[]) => void;
};

/** Word tiles that fly up to two ruled lines. A tap on a placed word sends it back. */
export function Tiles({ tiles, slots, lang, verdict, onChange }: Props) {
  const sound = useSound();
  const group = useId();
  const [placed, setPlaced] = useState<number[]>([]);
  const focusTile = useRef<number | null>(null);

  const change = (next: number[]) => {
    sound.effect('tap');
    setPlaced(next);
    onChange(next.flatMap((index) => tiles[index] ?? []));
  };
  const put = (index: number, event?: MouseEvent) => {
    if (placed.length === slots) return;
    const next = [...placed, index];
    if (event?.detail === 0) focusTile.current = nextFree(tiles, next, index);
    change(next);
  };
  const takeOut = (index: number, event?: MouseEvent) => {
    if (event?.detail === 0) focusTile.current = index;
    change(placed.filter((i) => i !== index));
  };
  useNumberKeys([...tiles.keys()], (i) => (placed.includes(i) ? takeOut(i) : put(i)), !verdict);

  const outcome: TileState = !verdict ? 'open' : verdict.ok ? 'right' : 'wrong';
  return (
    <LayoutGroup id={group}>
      <div className="flex flex-col gap-5 short:gap-2 md:mx-auto md:w-full md:max-w-2xl">
        {slots && (
          <p id={`${group}-places`} className="sr-only">
            {placed.length} of {slots} parts
          </p>
        )}
        <Reaction kind={outcome === 'open' ? 'none' : outcome}>
          <fieldset
            aria-label="Your answer"
            aria-describedby={slots ? `${group}-places` : undefined}
            className={slots ? inSlots : onLines}
          >
            {placed.map((index) => (
              <Flying key={index} index={index}>
                <Tile
                  state={outcome}
                  lang={lang}
                  disabled={!!verdict}
                  onClick={(event) => takeOut(index, event)}
                  className="mb-1 min-h-11.5 tiny:min-h-10"
                >
                  {tiles[index]}
                </Tile>
              </Flying>
            ))}
            {[...Array(slots ?? 0).keys()].slice(placed.length).map((place) => (
              <span
                key={place}
                className="min-h-12.5 rounded-xl border-2 border-dashed border-muted bg-soft"
              />
            ))}
          </fieldset>
        </Reaction>
        <TileBank
          tiles={tiles}
          used={placed}
          lang={lang}
          label={slots ? 'Parts to use' : 'Words to use'}
          focus={focusTile}
          isFixed={!!verdict}
          onPut={put}
          className={slots ? 'grid grid-cols-3 [&_button]:justify-center' : 'flex flex-wrap justify-center'}
        />
      </div>
    </LayoutGroup>
  );
}

const onLines =
  'flex min-h-[calc(2*var(--row)+2px)] min-w-0 flex-wrap content-start gap-x-2 gap-y-2.5 bg-[repeating-linear-gradient(transparent_0_calc(var(--row)-2px),var(--line)_calc(var(--row)-2px)_var(--row))] pt-1.5 [--row:3.75rem] short:gap-y-1.5 short:pt-1 short:[--row:3.375rem] tiny:[--row:3.125rem]';
const inSlots =
  'grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,4.5rem),1fr))] gap-2 border-b-2 border-line pb-5 short:pb-3 [&_button]:justify-center';
