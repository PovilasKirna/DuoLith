import type { ComponentProps } from 'react';
import { cx } from '@/lib/cx';
import { TapTick } from './TapTick';

export type ChoiceState = 'open' | 'picked' | 'right' | 'wrong' | 'done';

const states: Record<ChoiceState, string> = {
  open: 'border-line bg-panel text-ink [--key-edge:var(--color-edge)]',
  picked: 'border-baltic bg-pick text-pick-ink [--key-edge:var(--color-baltic)]',
  right: 'border-meadow bg-right text-right-ink [--key-edge:var(--color-meadow)]',
  wrong: 'border-brick bg-wrong text-wrong-ink [--key-edge:var(--color-brick)]',
  done: 'border-line bg-soft text-muted [--key-edge:var(--color-edge)]',
};

type Props = ComponentProps<'button'> & { state?: ChoiceState };

/** A large answer tile: letters, pictures, endings and meanings all use it. */
export function Choice({ state = 'open', className, children, ...rest }: Props) {
  return (
    <button
      type="button"
      aria-pressed={state === 'picked' || state === 'wrong' || state === 'right'}
      className={cx(
        'key relative select-none rounded-[20px] border-[3px] font-semibold [--key-depth:6px]',
        states[state],
        className,
      )}
      {...rest}
    >
      {children}
      {!rest.disabled && !rest['aria-disabled'] && <TapTick />}
    </button>
  );
}
