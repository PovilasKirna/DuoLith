import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { TapTick } from './TapTick';

export const tileVariants = cva(
  'key relative flex min-h-12.5 max-w-full select-none items-center gap-2 rounded-xl border-2 bg-panel px-4 text-left text-xl font-medium leading-tight text-ink wrap-anywhere [--key-depth:4px] short:min-h-11 short:px-3.5 short:text-lg',
  {
    variants: {
      state: {
        open: 'border-line [--key-edge:var(--color-edge)]',
        right: 'border-meadow [--key-edge:var(--color-meadow)]',
        wrong: 'border-brick [--key-edge:var(--color-brick)]',
      },
    },
    defaultVariants: { state: 'open' },
  },
);

export type TileState = NonNullable<VariantProps<typeof tileVariants>['state']>;

type Props = ComponentProps<'button'> & VariantProps<typeof tileVariants>;

/** A small key with a word or a letter, to build an answer with. */
export function Tile({ state, className, children, ...rest }: Props) {
  return (
    <button type="button" className={cn(tileVariants({ state }), className)} {...rest}>
      {children}
      {!rest.disabled && <TapTick />}
    </button>
  );
}
