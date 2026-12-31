import { motion } from 'motion/react';
import { type MouseEvent, type ReactNode, type RefObject, useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import { Tile, tileVariants } from '@/ui/Tile';
import { keyFor } from './keys';

type Props = {
  tiles: string[];
  /** The ones that are in the answer. Their places stay, so that no tile moves. */
  used: (number | null)[];
  lang: 'lt' | 'en';
  label: string;
  /** Which tile gets the focus next, for someone who pressed one from the keyboard. */
  focus: RefObject<number | null>;
  isFixed: boolean;
  onPut: (index: number, event: MouseEvent) => void;
  className: string;
};

/** The tiles to choose from, under the answer. */
export function TileBank({ tiles, used, lang, label, focus, isFixed, onPut, className }: Props) {
  const bank = useRef<HTMLFieldSetElement>(null);

  // A tile leaves its place when it's pressed. From the keyboard, focus moves on to the next one instead of getting lost.
  useEffect(() => {
    if (focus.current === null) return;
    bank.current
      ?.querySelector<HTMLElement>(`[data-tile="${focus.current}"]`)
      ?.focus({ preventScroll: true });
    focus.current = null;
  });

  return (
    <fieldset
      ref={bank}
      aria-label={label}
      className={cn(
        'min-w-0 gap-x-2.5 gap-y-3.5 pt-3.5 pb-2 short:gap-x-2 short:gap-y-2.5 short:pt-2 tiny:gap-y-2 tiny:pt-1 tiny:pb-1.5',
        className,
      )}
    >
      {tiles.map((word, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a word can come twice, and the tiles never move
        <div key={index} className="grid max-w-full rounded-xl bg-used">
          {used.includes(index) ? (
            <span aria-hidden="true" className={cn(tileVariants(), 'invisible')}>
              <TileFace word={word} index={index} />
            </span>
          ) : (
            <Flying index={index}>
              <Tile lang={lang} data-tile={index} disabled={isFixed} onClick={(event) => onPut(index, event)}>
                <TileFace word={word} index={index} />
              </Tile>
            </Flying>
          )}
        </div>
      ))}
    </fieldset>
  );
}

/** The free tile after this one, or the first. */
export const nextFree = (tiles: string[], used: (number | null)[], index: number) => {
  const free = [...tiles.keys()].filter((i) => !used.includes(i));
  return free.find((i) => i > index) ?? free[0] ?? null;
};

/** Moves its tile between the bank and the answer. Around the button, whose own press effect also uses transforms. */
export function Flying({ index, children }: { index: number; children: ReactNode }) {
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
