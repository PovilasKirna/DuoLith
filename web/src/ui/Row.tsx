import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export const rowVariants = cva(
  'flex min-h-21 items-center gap-3.5 rounded-3xl border-2 border-line py-3 pr-4 pl-3 text-left leading-snug wrap-anywhere',
  {
    variants: {
      variant: {
        default: '',
        /** There's nothing to do here now. */
        muted: 'bg-soft',
        /** For a label around a switch. */
        label: 'cursor-pointer bg-panel',
        /** For a button or a link. */
        button: 'key mb-(--key-depth) bg-panel [--key-edge:var(--color-edge)]',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

type Props = ComponentProps<'div'> &
  VariantProps<typeof rowVariants> & {
    /** Gives the look to its only child instead, such as a button. */
    asChild?: boolean;
  };

/** A card as wide as the page, with an icon, a title and something at the end. */
export function Row({ variant, asChild, className, ...rest }: Props) {
  const Tag = asChild ? Slot.Root : 'div';
  return <Tag data-slot="row" className={cn(rowVariants({ variant }), className)} {...rest} />;
}

/** A row that is one button, for a DialogTrigger. */
export function RowButton({ className, ...rest }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      data-slot="row"
      className={cn(rowVariants({ variant: 'button' }), className)}
      {...rest}
    />
  );
}

export function RowIcon({ colour, children }: { colour: string; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-14 flex-none place-items-center rounded-2xl text-white shadow-[inset_0_-5px_0_rgb(0_0_0/.28)]',
        colour,
      )}
    >
      {children}
    </span>
  );
}

export function RowText({ title, detail }: { title: string; detail: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <b className="block text-lg">{title}</b>
      <span className="text-muted">{detail}</span>
    </span>
  );
}
