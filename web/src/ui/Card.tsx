import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

type Props = ComponentProps<'section'> & {
  /** Gives the look to its only child instead, such as a list. */
  asChild?: boolean;
};

export function Card({ asChild, className, ...rest }: Props) {
  const Tag = asChild ? Slot.Root : 'section';
  return (
    <Tag
      className={cn('flex flex-none flex-col gap-3.5 rounded-3xl border-2 border-line p-5', className)}
      {...rest}
    />
  );
}

/** The title, with anything else at the other end of the line. */
export function CardHeader({ className, ...rest }: ComponentProps<'div'>) {
  return <div className={cn('flex items-center justify-between gap-2', className)} {...rest} />;
}

export function CardTitle({ className, children, ...rest }: ComponentProps<'h2'>) {
  return (
    <h2 className={cn('text-lg font-bold', className)} {...rest}>
      {children}
    </h2>
  );
}
