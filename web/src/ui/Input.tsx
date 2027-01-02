import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export const inputVariants = cva(
  'w-full min-w-0 rounded-2xl text-ink placeholder:text-muted aria-invalid:border-brick',
  {
    variants: {
      size: {
        default: 'min-h-12.5 border-2 border-line bg-panel px-4 focus:border-baltic',
        /** The one field a screen is about. Its border has a colour already, so the focus makes that thicker. */
        lg: 'h-16 border-3 border-baltic -outline-offset-1 aria-invalid:outline-brick bg-soft px-4.5 text-xl font-medium short:h-14 tiny:h-12 keyboard:h-11',
      },
    },
    defaultVariants: { size: 'default' },
  },
);

type Props = Omit<ComponentProps<'input'>, 'size'> & VariantProps<typeof inputVariants>;

export function Input({ size, className, ...rest }: Props) {
  return <input className={cn(inputVariants({ size }), className)} {...rest} />;
}
