import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { TapTick } from './TapTick';

export const choiceVariants = cva(
  'key relative select-none rounded-3xl border-3 font-semibold [--key-depth:6px]',
  {
    variants: {
      /** Once it has a colour, the outline of the focus makes its border thicker. Around it, that would be a second one. */
      state: {
        open: 'border-line bg-panel text-ink [--key-edge:var(--color-edge)]',
        picked:
          'border-pick-line outline-pick-line -outline-offset-1 bg-pick text-pick-ink [--key-edge:var(--color-baltic)]',
        right:
          'border-meadow outline-meadow -outline-offset-1 bg-right text-right-ink [--key-edge:var(--color-meadow)]',
        wrong:
          'border-brick outline-brick -outline-offset-1 bg-wrong text-wrong-ink [--key-edge:var(--color-brick)]',
      },
      size: {
        /** No size of its own, for tiles in a grid. */
        default: '',
        /** A full-width row, with a detail at the end. */
        row: 'flex min-h-16 items-center justify-between gap-3 px-4.5 py-2 text-left text-lg leading-tight',
      },
    },
    defaultVariants: { state: 'open', size: 'default' },
  },
);

export type ChoiceState = NonNullable<VariantProps<typeof choiceVariants>['state']>;

type Props = ComponentProps<'button'> & VariantProps<typeof choiceVariants>;

/** A large answer tile: letters, pictures, endings and meanings all use it. */
export function Choice({ state = 'open', size, className, children, ...rest }: Props) {
  return (
    <button
      type="button"
      aria-pressed={state !== 'open'}
      className={cn(choiceVariants({ state, size }), className)}
      {...rest}
    >
      {children}
      {!rest.disabled && !rest['aria-disabled'] && <TapTick />}
    </button>
  );
}
