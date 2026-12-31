import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { inputVariants } from './Input';

/** For many lines of text. It scrolls when there's more than fits. */
export function TextArea({ className, ...rest }: ComponentProps<'textarea'>) {
  return <textarea className={cn(inputVariants(), 'resize-y py-3 leading-normal', className)} {...rest} />;
}
