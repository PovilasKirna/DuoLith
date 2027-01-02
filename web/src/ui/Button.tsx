import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { TapTick } from './TapTick';

export const buttonVariants = cva(
  'relative flex shrink-0 select-none items-center justify-center gap-2 font-bold leading-tight',
  {
    variants: {
      variant: {
        default: 'key bg-amber text-on-amber [--key-edge:var(--color-amber-edge)]',
        secondary: 'key border-2 border-line bg-ground text-ink [--key-edge:var(--color-edge)]',
        success: 'key bg-meadow text-white [--key-edge:var(--color-meadow-edge)]',
        destructive: 'key bg-brick text-white [--key-edge:var(--color-brick-edge)]',
        /** For anything that makes a sound. */
        info: 'key bg-baltic text-white [--key-edge:var(--color-baltic-edge)]',
        /** For amber backgrounds. */
        dark: 'key bg-night text-white [--key-edge:var(--color-night-edge)]',
        outline: 'border-2 border-line bg-panel text-ink',
        ghost: 'text-muted',
        link: 'text-pick-text',
      },
      size: {
        // The edge is a shadow, which takes no room. The margin gives it some, so that it counts as part of the button.
        default: 'mb-[var(--key-depth,0px)] min-h-13.5 w-full rounded-2xl px-3 text-center text-lg',
        /** Full width on phones, and as wide as its text on computers. */
        fit: 'mb-[var(--key-depth,0px)] min-h-13.5 w-full rounded-2xl px-6 text-lg md:w-auto md:min-w-45',
        /** One of two next to each other, in a group of the default size. */
        half: 'mb-[var(--key-depth,0px)] min-h-13.5 min-w-0 flex-1 rounded-2xl px-1.5 text-base tiny:px-1 tiny:text-sm',
        /** Side by side: a page's buttons in the admin panel on a computer, and the numbers of pages. */
        side: 'mb-[var(--key-depth,0px)] min-h-11.5 rounded-xl px-4.5 text-base [--key-depth:4px]',
        /** For one thing on the page, next to that thing. Not under a button of the default size. */
        sm: 'mb-[var(--key-depth,0px)] min-h-11 min-w-11 rounded-xl px-2 text-base font-semibold',
        icon: 'size-11 rounded-xl [--key-depth:4px]',
        'icon-lg': 'h-13.5 w-14 rounded-2xl tiny:h-11.5 tiny:w-12 keyboard:h-11 keyboard:w-12',
        'icon-xl':
          'h-27 w-28 rounded-4xl [--key-depth:7px] short:h-22 short:w-23 tiny:h-18 tiny:w-19 keyboard:h-11 keyboard:w-16 keyboard:rounded-2xl keyboard:[--key-depth:5px] keyboard:[&>svg]:size-7.5',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

type Props = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> &
  (
    | { asChild?: false }
    /** Gives the look to its only child instead, such as a link. Only a button can be disabled. */
    | { asChild: true; disabled?: never }
  );

export function Button({ variant, size, asChild, disabled, className, children, ...rest }: Props) {
  const look = cn(
    buttonVariants({ variant: disabled ? null : variant, size }),
    disabled &&
      (variant === 'ghost' || variant === 'link'
        ? 'text-muted'
        : 'key bg-used text-muted [--key-edge:var(--color-used)]'),
    className,
  );
  // Links don't tick: the router cancels the tap, and the switch with it.
  if (asChild)
    return (
      <Slot.Root
        data-slot="button"
        data-variant={variant ?? 'default'}
        data-size={size ?? 'default'}
        className={look}
        {...rest}
      >
        {children}
      </Slot.Root>
    );
  return (
    <button
      type="button"
      data-slot="button"
      data-variant={variant ?? 'default'}
      data-size={size ?? 'default'}
      disabled={disabled}
      className={look}
      {...rest}
    >
      {children}
      {!disabled && <TapTick />}
    </button>
  );
}

/** Buttons under each other, all the same size and equally far apart: links first, then the others, and the main one last. */
export const Buttons = ({ className, ...rest }: ComponentProps<'div'>) => (
  <div data-slot="buttons" className={cn('flex w-full flex-col gap-4', className)} {...rest} />
);
