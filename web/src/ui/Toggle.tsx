import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { TapTick } from './TapTick';

type Props = Omit<ComponentProps<'button'>, 'aria-pressed'> & { pressed: boolean };

/** A pill that is on or off, such as a filter. */
export function Toggle({ pressed, className, children, ...rest }: Props) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cn(
        'relative min-h-11.5 rounded-full border-2 px-4.5 font-semibold',
        pressed ? 'border-baltic bg-pick text-pick-ink' : 'border-line bg-panel',
        className,
      )}
      {...rest}
    >
      {children}
      {!rest.disabled && <TapTick />}
    </button>
  );
}
