import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

type Props = ComponentProps<'a'> & {
  /** Gives the look to its only child instead, such as a link of the router. */
  asChild?: boolean;
};

/** A link inside a sentence. On its own, a link is a Button with the variant "link". */
export function TextLink({ asChild, className, ...rest }: Props) {
  const Tag = asChild ? Slot.Root : 'a';
  return (
    <Tag
      className={cn('font-semibold text-pick-text underline underline-offset-2 wrap-anywhere', className)}
      {...rest}
    />
  );
}
